-- Each community picks a look and feel (colors, fonts, corner style) for its members.
-- 'classic' = the original teal look. 'crimson' = elegant charcoal and crimson.
-- 'sage' = calm school green. Leaders change it on the Admin page.

alter table public.communities
  add column theme text not null default 'classic' check (theme in ('classic', 'crimson', 'sage'));

grant update (theme) on public.communities to authenticated;

-- The open community now also returns its theme, so every page can be styled to match.
drop function public.open_community();
create function public.open_community()
returns table (id uuid, name text, role text, building text, unit_number text, status text, theme text)
language plpgsql security definer set search_path = public as $$
declare
  v_id uuid := public.current_community();
begin
  if v_id is null then
    select m.community_id into v_id
    from public.memberships m join public.communities c on c.id = m.community_id
    where m.user_id = auth.uid() and m.status = 'verified' and c.status = 'active'
    order by m.created_at limit 1;
    if v_id is not null then
      update public.profiles set current_community_id = v_id where profiles.id = auth.uid();
    end if;
  end if;
  return query
    select c.id, c.name, m.role, m.building, m.unit_number, m.status, c.theme
    from public.communities c join public.memberships m on m.community_id = c.id and m.user_id = auth.uid()
    where c.id = v_id;
end;
$$;
revoke execute on function public.open_community() from anon, public;
grant execute on function public.open_community() to authenticated;

notify pgrst, 'reload schema';
