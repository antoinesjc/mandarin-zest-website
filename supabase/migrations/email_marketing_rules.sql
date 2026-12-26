-- Email audiences as rules (Dec 2026): audience = { mode: "all" | "any", rules: [{ tok, not }] }.
-- Everyone who could be emailed (subscribed contacts + app users) is checked against the rules: with "all" every rule must
-- hold, with "any" at least one. A rule is a token (see mk_tok) or its opposite (not = true).
create or replace function public.mk_audience_rules(p_mode text, p_rules jsonb) returns table(email text, name text)
language plpgsql stable security definer set search_path to '' as $$
begin
  if not (public.site_is_admin() or coalesce(auth.role(), '') = 'service_role') then raise exception 'admins only'; end if;
  return query
  with app as (
    select lower(u.email) em, coalesce(nullif(p.display_name, ''), split_part(u.email, '@', 1)) nm, public.access_role(u.email) ar
    from auth.users u left join public.profiles p on p.id = u.id where u.email is not null
  ), uni as (
    select c.email em, coalesce(c.name, c.first_name) nm from public.mk_contacts c where c.status = 'subscribed'
    union all select a.em, a.nm from app a
  ), r as (
    select x->>'tok' tok, coalesce((x->>'not')::boolean, false) neg from jsonb_array_elements(coalesce(p_rules, '[]')) x where coalesce(x->>'tok', '') <> ''
  ), cand as (select distinct on (u.em) u.em, u.nm from uni u order by u.em, u.nm nulls last)
  select x.em, x.nm from cand x left join app a on a.em = x.em
  where x.em ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'
    and exists (select 1 from r)
    and not exists (select 1 from public.mk_contacts c where c.email = x.em and c.status <> 'subscribed')
    and case when p_mode = 'any'
      then exists (select 1 from r where public.mk_tok(x.em, a.ar, a.em is not null, r.tok) <> r.neg)
      else not exists (select 1 from r where public.mk_tok(x.em, a.ar, a.em is not null, r.tok) = r.neg) end
  order by x.em;
end $$;
