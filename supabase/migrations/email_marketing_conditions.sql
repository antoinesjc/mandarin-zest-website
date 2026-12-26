-- Email audiences with conditions (Dec 2026): "has tag X, and also received email Y but didn't open it".
-- audience = { lists: any of (OR), require: all of (AND), exclude: none of }.
-- New tokens about past emails (a campaign id after the colon). Mail scanners (mk_sends.bot) never count as opens or clicks.
--   camp-got:<id> received it · camp-opened:<id> · camp-clicked:<id> · camp-notopened:<id> received it, didn't open
--   camp-notclicked:<id> received it, didn't click · camp-notgot:<id> never received it

create or replace function public.mk_tok(e text, ar text, is_app boolean, l text) returns boolean language sql stable set search_path to '' as $$
  select case
    when l like 'camp-notgot:%' then not exists (select 1 from public.mk_sends s where s.email = e and s.status = 'sent' and s.campaign_id::text = split_part(l, ':', 2))
    when l like 'camp-%:%' then exists (select 1 from public.mk_sends s where s.email = e and s.status = 'sent' and s.campaign_id::text = split_part(l, ':', 2)
      and case split_part(l, ':', 1)
        when 'camp-got' then true
        when 'camp-opened' then s.opened_at is not null and not s.bot
        when 'camp-clicked' then s.clicked_at is not null and not s.bot
        when 'camp-notopened' then s.opened_at is null or s.bot
        when 'camp-notclicked' then s.clicked_at is null or s.bot
        else false end)
    when l like 'app-%' then coalesce(is_app, false) and (l = 'app-all' or (l = 'app-club' and ar = 'member') or (l = 'app-self' and ar = 'self')
      or (l = 'app-paying' and ar in ('member', 'self')) or (l = 'app-trial' and ar = 'trial') or (l = 'app-ended' and ar is null))
    else exists (select 1 from public.mk_contacts c where c.email = e and public.mk_match(c, l))
  end
$$;

drop function if exists public.mk_audience(text[], text[]);
create or replace function public.mk_audience(p_lists text[], p_exclude text[] default '{}', p_require text[] default '{}') returns table(email text, name text)
language plpgsql stable security definer set search_path to '' as $$
begin
  if not (public.site_is_admin() or coalesce(auth.role(), '') = 'service_role') then raise exception 'admins only'; end if;
  return query
  with app as (
    select lower(u.email) em, coalesce(nullif(p.display_name, ''), split_part(u.email, '@', 1)) nm, public.access_role(u.email) ar
    from auth.users u left join public.profiles p on p.id = u.id where u.email is not null
  ), cand as (
    select c.email em, coalesce(c.name, c.first_name) nm from public.mk_contacts c
      where c.status = 'subscribed' and exists (select 1 from unnest(p_lists) l where l not like 'app-%' and l not like 'camp-%' and public.mk_match(c, l))
    union all
    select a.em, a.nm from app a where exists (select 1 from unnest(p_lists) l where l like 'app-%' and public.mk_tok(a.em, a.ar, true, l))
    union all
    select s.email, s.name from public.mk_sends s where s.status = 'sent'
      and exists (select 1 from unnest(p_lists) l where l like 'camp-%' and l not like 'camp-notgot:%' and public.mk_tok(s.email, null, false, l))
  )
  select distinct on (x.em) x.em, x.nm from cand x left join app a on a.em = x.em
  where x.em ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'
    and not exists (select 1 from unnest(p_exclude) l where public.mk_tok(x.em, a.ar, a.em is not null, l))
    and not exists (select 1 from unnest(p_require) l where not public.mk_tok(x.em, a.ar, a.em is not null, l))
    and not exists (select 1 from public.mk_contacts c where c.email = x.em and c.status <> 'subscribed')
  order by x.em;
end $$;

-- mk_lists also returns the emails already sent, for the "past emails" conditions
create or replace function public.mk_sent_camps() returns jsonb language plpgsql stable security definer set search_path to '' as $$
begin
  if not public.site_is_admin() then raise exception 'admins only'; end if;
  return (select coalesce(jsonb_agg(x order by x.at desc), '[]') from (
    select c.id, c.name, coalesce(c.sent_at, c.started_at) at,
      count(s.id) filter (where s.status = 'sent') got,
      count(s.id) filter (where s.status = 'sent' and s.opened_at is not null and not s.bot) opened,
      count(s.id) filter (where s.status = 'sent' and s.clicked_at is not null and not s.bot) clicked
    from public.mk_campaigns c join public.mk_sends s on s.campaign_id = c.id
    where c.status in ('sent', 'sending') group by c.id) x);
end $$;
