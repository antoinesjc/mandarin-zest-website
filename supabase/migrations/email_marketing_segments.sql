-- Email marketing segments (Dec 2026)
-- * pdfs: the free PDFs someone asked for (canonical ids: hsk-1, hsk-all, tocfl-novice-1, tocfl-all, phrases, ...)
-- * level / level_from / level_rank: an estimate of the HSK level they study at. Strongest signal wins:
--     3 = HSK test result, 2 = words they know on the HSK words map, 1 = the vocabulary list they downloaded (lowest one).
-- * engagement, from our own tracking: opens, clicks, and what they clicked (app, club, bootcamps, website, social).
--   Mail scanners (often at universities) "click" every link in an email: a send with 4+ different links clicked is
--   marked bot and its opens and clicks are left out.
-- * seg: every derived segment as tokens (lvl-3, lvl-beg, open-active, click-app, ...) so the board can filter on one column.

alter table public.mk_contacts
  add column if not exists pdfs text[] not null default '{}',
  add column if not exists level smallint,
  add column if not exists level_from text,
  add column if not exists level_rank smallint not null default 0,
  add column if not exists clicked text[] not null default '{}',
  add column if not exists clicked_ext text[] not null default '{}',
  add column if not exists last_open_at timestamptz,
  add column if not exists last_click_at timestamptz,
  add column if not exists seg text[] not null default '{}';
alter table public.mk_sends add column if not exists bot boolean not null default false;
create index if not exists mk_sends_email on public.mk_sends (email);
create index if not exists mk_contacts_seg on public.mk_contacts using gin (seg);
create index if not exists mk_contacts_pdfs on public.mk_contacts using gin (pdfs);

-- what kind of link a url is
create or replace function public.mk_link_kind(u text) returns text language sql immutable set search_path to '' as $$
  select case
    when u ~* 'bootcamp' then 'bootcamp'
    when u ~* 'club' then 'club'
    when u ~* '^https?://app\.mandarinzest\.com' then 'app'
    when u ~* 'shop|etsy\.com' then 'shop'
    when u ~* 'instagram\.com|youtube\.com|youtu\.be|substack\.com|linkedin\.com|discord\.(gg|com)|tiktok\.com|facebook\.com' then 'social'
    when u ~* 'mandarinzest\.com' then 'website'
    else 'other' end
$$;

-- form "source | detail" → canonical PDF ids
create or replace function public.mk_pdf_ids(p_source text, p_detail text) returns text[] language plpgsql immutable set search_path to '' as $$
declare s text := lower(trim(coalesce(p_source, ''))); d text := lower(trim(coalesce(p_detail, '')));
begin
  d := regexp_replace(d, '\s+', ' ', 'g');
  if d = '' then return '{}'; end if;
  if s in ('hsk-levels', 'hsk-vocab-pdfs') then
    if d ~ '^all' then return array['hsk-all']; end if;
    if d ~ '7' and d ~ '9' then return array['hsk-7-9']; end if;
    if d ~ '^(hsk|level)?[ -]?[1-6]$' then return array['hsk-' || substring(d from '[1-6]')]; end if;
    return '{}';
  end if;
  if s = 'tocfl-levels' or d ~ '^(tocfl-)?(novice|level)-[0-9]$' then
    if d ~ '^all' then return array['tocfl-all']; end if;
    d := regexp_replace(d, '^tocfl-', '');
    if d ~ '^(novice-[12]|level-[1-6])$' then return array['tocfl-' || d]; end if;
    return '{}';
  end if;
  if s in ('free-pdf', 'pdf', 'email-pdf') then
    d := regexp_replace(d, '[^a-z0-9-]+', '-', 'g');
    if d ~ '^hsk-?[1-6]$' then return array['hsk-' || substring(d from '[1-6]')]; end if;
    return array[left(trim(both '-' from d), 60)];
  end if;
  return '{}';
end $$;

-- the HSK level a vocabulary list is for (TOCFL mapped roughly: Novice 1 ≈ HSK 1 ... Level 4 ≈ HSK 5)
create or replace function public.mk_pdf_level(p text) returns smallint language sql immutable set search_path to '' as $$
  select case
    when p ~ '^hsk-[1-6]$' then substring(p from '[1-6]')::smallint
    when p = 'hsk-7-9' then 7
    when p = 'tocfl-novice-1' then 1 when p = 'tocfl-novice-2' then 2 when p = 'tocfl-level-1' then 2
    when p = 'tocfl-level-2' then 3 when p = 'tocfl-level-3' then 4 when p = 'tocfl-level-4' then 5
    when p in ('tocfl-level-5', 'tocfl-level-6') then 6 end::smallint
$$;

create or replace function public.mk_pdf_label(p text) returns text language sql immutable set search_path to '' as $$
  select case
    when p ~ '^hsk-[1-6]$' then 'HSK ' || substring(p from '[1-6]') when p = 'hsk-7-9' then 'HSK 7-9'
    when p ~ '^tocfl-novice-' then 'TOCFL Novice ' || right(p, 1) when p ~ '^tocfl-level-' then 'TOCFL Level ' || right(p, 1)
    else p end
$$;

-- recompute engagement + segment tokens for some contacts (null = everyone)
create or replace function public.mk_refresh(p_emails text[] default null) returns void language plpgsql security definer set search_path to '' as $$
begin
  with s as (
    select x.email,
      count(*) filter (where x.status = 'sent') sent,
      count(*) filter (where x.opened_at is not null and not x.bot) opens,
      count(*) filter (where x.clicked_at is not null and not x.bot) clicks,
      max(x.opened_at) filter (where not x.bot) lo, max(x.clicked_at) filter (where not x.bot) lc
    from public.mk_sends x where p_emails is null or x.email = any (p_emails) group by x.email
  ), r as (  -- opened one of their last 3 emails
    select y.email, bool_or(y.opened_at is not null and not y.bot) recent from (
      select x.email, x.opened_at, x.bot, row_number() over (partition by x.email order by x.sent_at desc nulls last) rn
      from public.mk_sends x where x.status = 'sent' and (p_emails is null or x.email = any (p_emails))) y where y.rn <= 3 group by y.email
  ), k as (
    select x.email, array_agg(distinct public.mk_link_kind(c.links[l.link + 1])) kinds
    from public.mk_clicks l join public.mk_sends x on x.id = l.send_id and not x.bot join public.mk_campaigns c on c.id = x.campaign_id
    where p_emails is null or x.email = any (p_emails) group by x.email
  )
  update public.mk_contacts t set
    open_n = coalesce(s.opens, 0), click_n = coalesce(s.clicks, 0), last_open_at = s.lo, last_click_at = s.lc,
    clicked = (select coalesce(array_agg(distinct v order by v), '{}') from unnest(coalesce(k.kinds, '{}') || t.clicked_ext) v where v is not null),
    seg = array_remove(array[
      case when t.level is null then 'lvl-none' else 'lvl-' || t.level end,
      case when t.level <= 2 then 'lvl-beg' when t.level <= 4 then 'lvl-int' when t.level >= 5 then 'lvl-adv' end,
      case when t.sent_n = 0 then 'new' end,
      case when exists (select 1 from unnest(t.pdfs) p where p like 'tocfl-%') or 'tocfl-levels' = any (t.sources) or exists (select 1 from unnest(t.tags) g where g like 'taiwanese%') then 'int-taiwan' end,
      case when coalesce(s.opens, 0) >= 1 and coalesce(s.opens, 0) * 2 >= greatest(t.sent_n, 1) then 'open-active' end,
      case when coalesce(s.opens, 0) >= 1 and coalesce(s.opens, 0) * 2 < t.sent_n then 'open-some' end,
      case when t.sent_n >= 1 and coalesce(s.opens, 0) = 0 then 'open-never' end,
      case when r.recent then 'open-recent' end,
      case when coalesce(s.clicks, 0) >= 1 or cardinality(t.clicked_ext) > 0 then 'click-any' end,
      case when coalesce(s.clicks, 0) >= 2 then 'click-2' end,
      case when t.sent_n >= 1 and coalesce(s.clicks, 0) = 0 and cardinality(t.clicked_ext) = 0 then 'click-never' end
    ], null) || (select coalesce(array_agg('click-' || v), '{}') from (select distinct v from unnest(coalesce(k.kinds, '{}') || t.clicked_ext) v where v is not null and v <> 'other') z)
  from public.mk_contacts t0 left join s on s.email = t0.email left join r on r.email = t0.email left join k on k.email = t0.email
  where t.email = t0.email and (p_emails is null or t0.email = any (p_emails));
end $$;

-- one sign-up / download signal from a website form (also used by the importer)
create or replace function public.mk_signal(p_email text, p_source text, p_detail text, p_at timestamptz default now(), p_resub boolean default true,
  p_name text default null, p_clicked text[] default '{}') returns void language plpgsql security definer set search_path to '' as $$
declare e text := lower(trim(p_email)); s text := lower(trim(coalesce(p_source, '')));
  ids text[] := public.mk_pdf_ids(p_source, p_detail); w int; m text[]; lv smallint; rk smallint := 0; lf text; c record;
begin
  if e !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then return; end if;
  if s = 'hsk-map' and p_detail ~ '^\s*\d+\s+words' then
    w := substring(p_detail from '^\s*(\d+)')::int;
    lv := case when w < 150 then 1 when w < 300 then 2 when w < 600 then 3 when w < 1200 then 4 when w < 2500 then 5 else 6 end;
    rk := 2; lf := w || ' words known on the HSK map';
  elsif s = 'hsk-test' then
    m := regexp_match(coalesce(p_detail, ''), 'HSK\s*([1-6])\D+(\d+)\s*/\s*(\d+)');
    if m is not null then
      lv := least(m[1]::int + case when m[2]::numeric / greatest(m[3]::numeric, 1) >= 0.6 then 1 else 0 end, 7);
      rk := 3; lf := 'HSK ' || m[1] || ' test: ' || m[2] || '/' || m[3];
    end if;
  end if;
  insert into public.mk_contacts as t (email, name, first_name, sources, tags, pdfs, clicked_ext, created_at)
    values (e, nullif(trim(p_name), ''), nullif(split_part(trim(coalesce(p_name, '')), ' ', 1), ''), array[coalesce(nullif(s, ''), 'website')], '{}', ids, coalesce(p_clicked, '{}'), coalesce(p_at, now()))
  on conflict (email) do update set
    sources = (select array_agg(distinct v) from unnest(t.sources || excluded.sources) v),
    pdfs = (select coalesce(array_agg(distinct v), '{}') from unnest(t.pdfs || excluded.pdfs) v),
    clicked_ext = (select coalesce(array_agg(distinct v), '{}') from unnest(t.clicked_ext || excluded.clicked_ext) v),
    name = coalesce(t.name, excluded.name), first_name = coalesce(t.first_name, excluded.first_name),
    created_at = least(t.created_at, excluded.created_at),
    status = case when p_resub and t.status = 'unsubscribed' then 'subscribed' else t.status end,
    unsub_at = case when p_resub and t.status = 'unsubscribed' then null else t.unsub_at end,
    updated_at = now();
  select level_rank, pdfs into c from public.mk_contacts where email = e;
  if rk > 0 and rk >= c.level_rank then
    update public.mk_contacts set level = lv, level_from = lf, level_rank = rk where email = e;
  elsif c.level_rank <= 1 then
    select p into lf from unnest(c.pdfs) p where public.mk_pdf_level(p) is not null order by public.mk_pdf_level(p), p limit 1;
    if lf is not null then
      update public.mk_contacts set level = public.mk_pdf_level(lf), level_from = 'Downloaded the ' || public.mk_pdf_label(lf) || ' list', level_rank = 1 where email = e;
    end if;
  end if;
  perform public.mk_refresh(array[e]);
end $$;

-- bulk version for the board's importer: rows [{email, source, detail, at, name, clicked}]
create or replace function public.mk_signal_bulk(p_rows jsonb, p_resub boolean default false) returns int language plpgsql security definer set search_path to '' as $$
declare r jsonb; n int := 0;
begin
  if not (public.site_is_admin() or coalesce(auth.role(), '') = 'service_role') then raise exception 'admins only'; end if;
  for r in select * from jsonb_array_elements(p_rows) loop
    perform public.mk_signal(r->>'email', r->>'source', r->>'detail', coalesce((r->>'at')::timestamptz, now()), p_resub, r->>'name',
      coalesce((select array_agg(v) from jsonb_array_elements_text(r->'clicked') v), '{}'));
    n := n + 1;
  end loop;
  return n;
end $$;

-- tracking: a send that clicks 4+ different links is a mail scanner
create or replace function public.mk_track(p_tok text, p_kind text, p_link integer default null) returns void language plpgsql security definer set search_path to '' as $$
declare s record;
begin
  select id, email, opened_at, clicked_at into s from public.mk_sends where tok = p_tok;
  if not found then return; end if;
  if s.opened_at is null then update public.mk_sends set opened_at = now() where id = s.id; end if;
  if p_kind = 'c' then
    if p_link is not null and not exists (select 1 from public.mk_clicks where send_id = s.id and link = p_link) then insert into public.mk_clicks (send_id, link) values (s.id, p_link); end if;
    if s.clicked_at is null then update public.mk_sends set clicked_at = now() where id = s.id; end if;
    if (select count(distinct link) from public.mk_clicks where send_id = s.id) >= 4 then update public.mk_sends set bot = true where id = s.id; end if;
  end if;
  perform public.mk_refresh(array[s.email]);
end $$;

create or replace function public.mk_mark_sent(p_emails text[]) returns void language plpgsql security definer set search_path to '' as $$
begin
  update public.mk_contacts set sent_n = sent_n + 1, last_sent_at = now() where email = any (p_emails);
  perform public.mk_refresh(p_emails);
end $$;

-- one audience token → does this contact match
create or replace function public.mk_match(c public.mk_contacts, l text) returns boolean language sql stable set search_path to '' as $$
  select l = 'all' or (l like 'src:%' and substr(l, 5) = any (c.sources)) or (l like 'tag:%' and substr(l, 5) = any (c.tags))
    or (l like 'pdf:%' and (substr(l, 5) = any (c.pdfs) or (l = 'pdf:any' and cardinality(c.pdfs) > 0)))
    or (l like 'seg:%' and substr(l, 5) = any (c.seg))
$$;

create or replace function public.mk_audience(p_lists text[], p_exclude text[] default '{}') returns table(email text, name text)
language plpgsql stable security definer set search_path to '' as $$
begin
  if not (public.site_is_admin() or coalesce(auth.role(), '') = 'service_role') then raise exception 'admins only'; end if;
  return query
  with app as (
    select lower(u.email) email, coalesce(nullif(p.display_name, ''), split_part(u.email, '@', 1)) nm, public.access_role(u.email) ar
    from auth.users u left join public.profiles p on p.id = u.id where u.email is not null
  ), pick as (
    select c.email, coalesce(c.name, c.first_name) nm from public.mk_contacts c
      where c.status = 'subscribed' and exists (select 1 from unnest(p_lists) l where public.mk_match(c, l))
    union all
    select a.email, a.nm from app a, unnest(p_lists) l
      where (l = 'app-all') or (l = 'app-club' and a.ar = 'member') or (l = 'app-self' and a.ar = 'self')
         or (l = 'app-paying' and a.ar in ('member', 'self')) or (l = 'app-trial' and a.ar = 'trial') or (l = 'app-ended' and a.ar is null)
  ), excl as (
    select c.email from public.mk_contacts c where exists (select 1 from unnest(p_exclude) l where public.mk_match(c, l))
    union select a.email from app a, unnest(p_exclude) l
      where (l = 'app-all') or (l = 'app-club' and a.ar = 'member') or (l = 'app-self' and a.ar = 'self')
         or (l = 'app-paying' and a.ar in ('member', 'self')) or (l = 'app-trial' and a.ar = 'trial') or (l = 'app-ended' and a.ar is null)
  )
  select distinct on (x.email) x.email, x.nm from pick x
  where x.email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'
    and not exists (select 1 from excl e where e.email = x.email)
    and not exists (select 1 from public.mk_contacts c where c.email = x.email and c.status <> 'subscribed')
  order by x.email;
end $$;

create or replace function public.mk_lists() returns jsonb language plpgsql stable security definer set search_path to '' as $$
declare res jsonb;
begin
  if not public.site_is_admin() then raise exception 'admins only'; end if;
  with app as (select lower(u.email) email, public.access_role(u.email) ar from auth.users u where u.email is not null),
       ok as (select a.* from app a where not exists (select 1 from public.mk_contacts c where c.email = a.email and c.status <> 'subscribed')),
       sub as (select * from public.mk_contacts where status = 'subscribed')
  select jsonb_build_object(
    'all', (select count(*) from sub),
    'unsubscribed', (select count(*) from public.mk_contacts where status = 'unsubscribed'),
    'bounced', (select count(*) from public.mk_contacts where status in ('bounced', 'complained')),
    'sources', (select coalesce(jsonb_object_agg(s, n), '{}') from (select s, count(*) n from sub, unnest(sources) s group by s) x),
    'tags', (select coalesce(jsonb_object_agg(t, n), '{}') from (select t, count(*) n from sub, unnest(tags) t group by t) y),
    'pdfs', (select coalesce(jsonb_object_agg(p, n), '{}') from (select p, count(*) n from sub, unnest(pdfs) p group by p) z),
    'pdf_any', (select count(*) from sub where cardinality(pdfs) > 0),
    'segs', (select coalesce(jsonb_object_agg(g, n), '{}') from (select g, count(*) n from sub, unnest(seg) g group by g) w),
    'emailed', (select count(*) from sub where sent_n > 0),
    'app', jsonb_build_object('app-all', (select count(*) from ok), 'app-club', (select count(*) from ok where ar = 'member'), 'app-self', (select count(*) from ok where ar = 'self'),
      'app-paying', (select count(*) from ok where ar in ('member', 'self')), 'app-trial', (select count(*) from ok where ar = 'trial'), 'app-ended', (select count(*) from ok where ar is null))
  ) into res;
  return res;
end $$;

-- campaign stats leave out mail scanners
create or replace function public.mk_campaign_stats()
 returns table(id uuid, name text, subject text, sender text, status text, scheduled_at timestamptz, sent_at timestamptz, created_at timestamptz, updated_at timestamptz, audience jsonb, total bigint, sent bigint, failed bigint, opened bigint, clicked bigint, unsubscribed bigint)
 language plpgsql stable security definer set search_path to '' as $$
begin
  if not public.site_is_admin() then raise exception 'admins only'; end if;
  return query
  select c.id, c.name, c.subject, c.sender, c.status, c.scheduled_at, c.sent_at, c.created_at, c.updated_at, c.audience,
    count(s.id), count(s.id) filter (where s.status = 'sent'), count(s.id) filter (where s.status = 'failed'),
    count(s.id) filter (where s.opened_at is not null and not s.bot), count(s.id) filter (where s.clicked_at is not null and not s.bot),
    count(s.id) filter (where k.unsub_at is not null and k.unsub_at >= s.sent_at)
  from public.mk_campaigns c left join public.mk_sends s on s.campaign_id = c.id left join public.mk_contacts k on k.email = s.email
  group by c.id order by coalesce(c.sent_at, c.scheduled_at, c.updated_at) desc;
end $$;

revoke all on function public.mk_signal(text, text, text, timestamptz, boolean, text, text[]) from public, anon, authenticated;
revoke all on function public.mk_refresh(text[]) from public, anon, authenticated;
revoke all on function public.mk_track(text, text, integer) from public, anon, authenticated;
revoke all on function public.mk_mark_sent(text[]) from public, anon, authenticated;
grant execute on function public.mk_signal(text, text, text, timestamptz, boolean, text, text[]) to service_role;
grant execute on function public.mk_refresh(text[]) to service_role;
grant execute on function public.mk_track(text, text, integer) to service_role;
grant execute on function public.mk_mark_sent(text[]) to service_role;
