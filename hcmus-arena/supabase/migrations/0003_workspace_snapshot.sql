begin;
-- One consistent, RLS-filtered snapshot for the three-person MVP.
create function public.workspace_snapshot() returns jsonb
language sql stable security invoker set search_path='' as $$
  select jsonb_build_object(
    'members', (select jsonb_agg(to_jsonb(m) order by member_order) from
      (select id,team_id,member_order,cf_handle,cf_handle_verified_at,cf_rating,virtual_rating,tracking_started_at
       from public.team_members) m),
    'solves', (select jsonb_agg(to_jsonb(s)) from
      (select s.member_id,s.problem_id,s.first_ac_at,s.rating_at_solve from public.solved_problems s
       join public.team_members m on m.id=s.member_id where s.first_ac_at>=m.tracking_started_at) s),
    'events', (select jsonb_agg(to_jsonb(e) order by occurred_at desc,id) from
      (select id,actor_member_id,kind,problem_id,contest_id,occurred_at from public.team_events
       where kind in ('accepted','contest_started','contest_finished')) e),
    'notifications', (select jsonb_agg(to_jsonb(n)) from (select event_id,read_at from public.notifications) n),
    'bookmarks', (select jsonb_agg(problem_id) from public.bookmarks),
    'sessions', (select jsonb_agg(to_jsonb(v)) from
      (select id,member_id,contest_id,started_at,ends_at,finished_at,state from public.virtual_sessions) v)
  );
$$;
revoke all on function public.workspace_snapshot() from public,anon,service_role;
grant execute on function public.workspace_snapshot() to authenticated;
commit;
