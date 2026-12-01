begin;
alter table public.accepted_submission_history add column problem_key text;
alter table public.accepted_submission_history add column participant_type text;
create table public.cf_activity_state(member_id uuid primary key references public.team_members(id),last_attempt_at timestamptz,last_success_at timestamptz);
create table public.cf_activity_lease(team_id uuid primary key references public.teams(id),member_id uuid references public.team_members(id),token uuid,started_at timestamptz,expires_at timestamptz);
alter table public.cf_activity_state enable row level security;
alter table public.cf_activity_lease enable row level security;
revoke all on public.cf_activity_state,public.cf_activity_lease from anon,authenticated;
grant all on public.cf_activity_state,public.cf_activity_lease to service_role;

create function public.prepare_activity_sync(team_key uuid,member_key uuid default null) returns jsonb language plpgsql security definer set search_path='' as $$
declare m public.team_members; lease public.cf_activity_lease; attempt public.training_attempts; key uuid;
begin
 insert into public.cf_activity_lease(team_id) values(team_key) on conflict do nothing;
 select * into lease from public.cf_activity_lease where team_id=team_key for update;
 if lease.expires_at>clock_timestamp() or lease.started_at>clock_timestamp()-interval '20 seconds' then return jsonb_build_object('status','cooldown'); end if;
 select tm.* into m from public.team_members tm left join public.cf_activity_state st on st.member_id=tm.id
 where tm.team_id=team_key and tm.cf_handle_verified_at is not null and tm.tracking_started_at is not null
 and (member_key is null or tm.id=member_key)
 order by st.last_attempt_at nulls first,tm.member_order limit 1;
 if not found then return jsonb_build_object('status','handle_required'); end if;
 key=gen_random_uuid();
 update public.cf_activity_lease set member_id=m.id,token=key,started_at=clock_timestamp(),expires_at=clock_timestamp()+interval '55 seconds' where team_id=m.team_id;
 insert into public.cf_activity_state(member_id,last_attempt_at) values(m.id,clock_timestamp()) on conflict(member_id) do update set last_attempt_at=excluded.last_attempt_at;
 select * into attempt from public.training_attempts where member_id=m.id and state='active';
 return jsonb_build_object('status','ready','token',key,'member_id',m.id,'handle',m.cf_handle,'tracking_started_at',m.tracking_started_at,'attempt',case when attempt.id is null then null else to_jsonb(attempt) end);
end; $$;

create function public.claim_activity_sync(force_own boolean default false) returns jsonb language plpgsql security definer set search_path='' as $$
declare viewer public.team_members;
begin
 select * into viewer from public.team_members where auth_user_id=auth.uid();
 if viewer.id is null then raise exception 'No linked member' using errcode='42501'; end if;
 return public.prepare_activity_sync(viewer.team_id,case when force_own then viewer.id else null end);
end; $$;

create function public.member_tracked_solves(member_key uuid) returns table(team_id uuid,member_id uuid,problem_id text,first_ac_submission_id bigint,first_ac_at timestamptz,rating_at_solve integer)
language sql stable set search_path='' as $$
 with sources as (
  select s.team_id,s.member_id,s.problem_id,s.cf_submission_id,s.submitted_at,case when sp.first_ac_submission_id=s.cf_submission_id then sp.rating_at_solve else p.rating end as rating,0 as priority
  from public.submissions s join public.team_members m on m.id=s.member_id join public.problems p on p.id=s.problem_id
  left join public.solved_problems sp on sp.member_id=s.member_id and sp.problem_id=s.problem_id
  where s.member_id=member_key and s.verdict='OK' and s.submitted_at>=m.tracking_started_at
  union all
  select h.team_id,h.member_id,coalesce(h.problem_key,'cf:'||h.contest_id||':'||h.problem_index),h.cf_submission_id,h.submitted_at,h.rating,1 as priority
  from public.accepted_submission_history h join public.team_members m on m.id=h.member_id
  where h.member_id=member_key and h.submitted_at>=m.tracking_started_at
 ) select distinct on(s.member_id,s.problem_id) s.team_id,s.member_id,s.problem_id,s.cf_submission_id,s.submitted_at,s.rating
 from sources s order by s.member_id,s.problem_id,s.submitted_at,s.cf_submission_id,s.priority;
$$;
create function public.tracked_solves() returns table(team_id uuid,member_id uuid,problem_id text,first_ac_submission_id bigint,first_ac_at timestamptz,rating_at_solve integer)
language sql stable security definer set search_path='' as $$
 select s.* from public.team_members m cross join lateral public.member_tracked_solves(m.id) s
 where m.team_id in(select team_id from public.team_members where auth_user_id=auth.uid());
$$;

create function public.apply_live_activity(lease_token uuid,verified_handle text,batch jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare lease public.cf_activity_lease; m public.team_members; a public.training_attempts; hit record; solved record; meta public.accepted_submission_history;
begin
 select * into strict lease from public.cf_activity_lease where token=lease_token and expires_at>clock_timestamp() for update;
 select * into strict m from public.team_members where id=lease.member_id for update;
 if m.cf_handle_verified_at is null or lower(m.cf_handle)<>lower(verified_handle) then raise exception 'Handle changed'; end if;
 delete from public.accepted_submission_history h using jsonb_to_recordset(batch) b(id bigint,verdict text)
 where h.member_id=m.id and h.cf_submission_id=b.id and b.verdict is distinct from 'OK';
 insert into public.accepted_submission_history(team_id,member_id,cf_submission_id,submitted_at,contest_id,problem_index,name,rating,problem_key,participant_type)
 select m.team_id,m.id,b.id,b.at,b.contest_id,b.problem_index,b.name,b.rating,
 coalesce((select s->>'problem_id' from public.contests c cross join lateral jsonb_array_elements(coalesce(c.source_payload->'contest_problems','[]')) s
 where c.cf_contest_id=b.contest_id and s->>'problem_index'=b.problem_index limit 1),'cf:'||b.contest_id||':'||b.problem_index),b.participant_type
 from jsonb_to_recordset(batch) b(id bigint,at timestamptz,contest_id bigint,problem_index text,name text,rating integer,verdict text,participant_type text)
 where b.verdict='OK' and b.at>=m.tracking_started_at and b.at<=clock_timestamp()+interval '1 minute'
 on conflict(member_id,cf_submission_id) do update set name=excluded.name,problem_key=excluded.problem_key,participant_type=excluded.participant_type;
 update public.submissions s set verdict=b.verdict from jsonb_to_recordset(batch) b(id bigint,verdict text) where s.member_id=m.id and s.cf_submission_id=b.id;
 select * into a from public.training_attempts where member_id=m.id and state='active' for update;
 if found then
  select h.cf_submission_id,h.submitted_at,h.participant_type into hit from public.accepted_submission_history h
  where h.member_id=m.id and h.problem_key=a.problem_id and h.submitted_at>=a.started_at
  order by h.submitted_at,h.cf_submission_id limit 1;
  if found then perform public.confirm_training_ac(a.id,hit.cf_submission_id,hit.submitted_at,coalesce(hit.participant_type,'UNKNOWN')); end if;
 end if;
 for solved in select * from public.member_tracked_solves(m.id) loop
  select * into meta from public.accepted_submission_history where member_id=m.id and cf_submission_id=solved.first_ac_submission_id;
  insert into public.team_events(team_id,actor_member_id,kind,problem_id,occurred_at,dedupe_key,payload)
  values(m.team_id,m.id,'accepted',(select id from public.problems where id=solved.problem_id),solved.first_ac_at,'ac:'||m.id||':'||solved.problem_id,
   case when meta.cf_submission_id is null then '{}'::jsonb else jsonb_build_object('problem_id',solved.problem_id,'problem',jsonb_build_object('contestId',meta.contest_id,'index',meta.problem_index,'name',meta.name,'rating',meta.rating,'source',case when meta.contest_id>=100000 then 'gym' else 'cf' end)) end)
  on conflict(team_id,dedupe_key) do update set occurred_at=excluded.occurred_at,payload=excluded.payload;
 end loop;
 delete from public.team_events e where e.actor_member_id=m.id and e.kind='accepted'
 and not exists(select 1 from public.member_tracked_solves(m.id) s where 'ac:'||m.id||':'||s.problem_id=e.dedupe_key);
 update public.cf_activity_state set last_success_at=clock_timestamp() where member_id=m.id;
 update public.cf_activity_lease set expires_at=clock_timestamp() where team_id=m.team_id;
 return jsonb_build_object('accepted',a.id is not null and exists(select 1 from public.training_attempts where id=a.id and state='accepted'));
end; $$;
create function public.release_activity_sync(lease_token uuid) returns void language sql security definer set search_path='' as $$
 update public.cf_activity_lease set expires_at=clock_timestamp() where token=lease_token;
$$;
revoke all on function public.prepare_activity_sync(uuid,uuid),public.claim_activity_sync(boolean),public.apply_live_activity(uuid,text,jsonb),public.release_activity_sync(uuid),public.member_tracked_solves(uuid),public.tracked_solves() from public,anon,authenticated,service_role;
grant execute on function public.claim_activity_sync(boolean),public.tracked_solves() to authenticated;
grant execute on function public.prepare_activity_sync(uuid,uuid),public.apply_live_activity(uuid,text,jsonb),public.release_activity_sync(uuid),public.member_tracked_solves(uuid) to service_role;
create or replace view public.daily_member_stats with (security_invoker=true) as
 select s.team_id,s.member_id,(s.first_ac_at at time zone t.timezone)::date as activity_date,
 count(*)::integer as solved_count,coalesce(sum(s.rating_at_solve),0)::bigint as difficulty_sum,count(s.rating_at_solve)::integer as rated_count
 from public.tracked_solves() s join public.teams t on t.id=s.team_id
 group by s.team_id,s.member_id,(s.first_ac_at at time zone t.timezone)::date;
create or replace function public.workspace_snapshot() returns jsonb
language sql stable security invoker set search_path='' as $$
  select jsonb_build_object(
    'members', (select jsonb_agg(to_jsonb(m) order by member_order) from
      (select id,team_id,member_order,cf_handle,cf_handle_verified_at,cf_rating,virtual_rating,tracking_started_at
       from public.team_members) m),
    'solves', (select jsonb_agg(to_jsonb(s)) from
      (select s.member_id,s.problem_id,s.first_ac_at,s.rating_at_solve from public.tracked_solves() s
       join public.team_members m on m.id=s.member_id where s.first_ac_at>=m.tracking_started_at) s),
    'events', (select jsonb_agg(to_jsonb(e) order by occurred_at desc,id) from
      (select id,actor_member_id,kind,problem_id,contest_id,occurred_at,payload from public.team_events
       where kind in ('accepted','contest_started','contest_finished')) e),
    'notifications', (select jsonb_agg(to_jsonb(n)) from (select event_id,read_at from public.notifications) n),
    'bookmarks', (select jsonb_agg(problem_id) from public.bookmarks),
    'sessions', (select jsonb_agg(to_jsonb(v)) from
      (select id,member_id,contest_id,started_at,ends_at,finished_at,state from public.virtual_sessions) v)
  );
$$;
commit;
