begin;
create table public.training_attempts (
 id uuid primary key,member_id uuid not null references public.team_members(id),problem_id text not null references public.problems(id),
 started_at timestamptz not null default now(),finished_at timestamptz,submission_id bigint,
 state text not null default 'active' check(state in ('active','accepted','abandoned')),last_check_at timestamptz,
 check((state='accepted')=(submission_id is not null)),check(finished_at is null or finished_at>=started_at)
);
create unique index one_training_attempt on public.training_attempts(member_id) where state='active';
alter table public.training_attempts enable row level security;
revoke all on public.training_attempts from anon,authenticated;
grant select on public.training_attempts to authenticated;
grant all on public.training_attempts to service_role;
create policy own_training_attempt on public.training_attempts for select to authenticated using(public.is_own_member(member_id));
create function public.start_training(problem_key text,request_id uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare m public.team_members; a public.training_attempts;
begin
 select * into strict m from public.team_members where auth_user_id=auth.uid() for update;
 select * into a from public.training_attempts where id=request_id and member_id=m.id;
 if found then return to_jsonb(a); end if;
 if not exists(select 1 from public.problems where id=problem_key and not is_demo) then raise exception 'Unknown problem'; end if;
 update public.training_attempts set state='abandoned',finished_at=now() where member_id=m.id and state='active';
 insert into public.training_attempts(id,member_id,problem_id) values(request_id,m.id,problem_key) returning * into a;
 return to_jsonb(a);
end; $$;
create function public.training_status() returns jsonb language sql stable security definer set search_path='' as $$
 select to_jsonb(a) from public.training_attempts a join public.team_members m on m.id=a.member_id
 where m.auth_user_id=auth.uid() order by a.started_at desc limit 1;
$$;
create function public.claim_training_check() returns jsonb language plpgsql security definer set search_path='' as $$
declare m public.team_members; a public.training_attempts;
begin
 perform pg_advisory_xact_lock(2025,900);
 select * into strict m from public.team_members where auth_user_id=auth.uid() for update;
 select * into a from public.training_attempts where member_id=m.id and state='active' for update;
 if not found then return jsonb_build_object('status','idle'); end if;
 if m.cf_handle_verified_at is null then return jsonb_build_object('status','handle_required'); end if;
 if exists(select 1 from public.training_attempts where last_check_at>clock_timestamp()-interval '20 seconds') then return jsonb_build_object('status','cooldown'); end if;
 update public.training_attempts set last_check_at=clock_timestamp() where id=a.id;
 return jsonb_build_object('status','ready','attempt',to_jsonb(a),'handle',m.cf_handle,
  'aliases',(select jsonb_agg(jsonb_build_object('contestId',c.cf_contest_id,'index',s->>'problem_index'))
   from public.contests c cross join lateral jsonb_array_elements(coalesce(c.source_payload->'contest_problems','[]')) s
   where s->>'problem_id'=a.problem_id));
end; $$;
create function public.confirm_training_ac(attempt_key uuid,cf_submission bigint,submitted_at timestamptz,party_type text) returns void
language plpgsql security definer set search_path='' as $$
declare a public.training_attempts; m public.team_members; r integer;
begin
 select * into strict a from public.training_attempts where id=attempt_key for update;
 if a.state<>'active' then return; end if;
 if submitted_at<a.started_at or submitted_at>now()+interval '1 minute' then raise exception 'Invalid submission time'; end if;
 select * into strict m from public.team_members where id=a.member_id;
 select rating into r from public.problems where id=a.problem_id;
 insert into public.submissions(team_id,member_id,cf_submission_id,problem_id,submitted_at,verdict,participant_type)
 values(m.team_id,m.id,cf_submission,a.problem_id,submitted_at,'OK',party_type)
 on conflict(member_id,cf_submission_id) do nothing;
 insert into public.solved_problems(team_id,member_id,problem_id,first_ac_submission_id,first_ac_at,rating_at_solve)
 values(m.team_id,m.id,a.problem_id,cf_submission,submitted_at,r)
 on conflict(member_id,problem_id) do update set first_ac_submission_id=excluded.first_ac_submission_id,
 first_ac_at=excluded.first_ac_at,rating_at_solve=excluded.rating_at_solve
 where solved_problems.first_ac_at>excluded.first_ac_at;
 insert into public.team_events(team_id,actor_member_id,kind,problem_id,occurred_at,dedupe_key)
 values(m.team_id,m.id,'accepted',a.problem_id,submitted_at,'ac:'||m.id||':'||a.problem_id) on conflict(team_id,dedupe_key) do nothing;
 update public.training_attempts set state='accepted',finished_at=submitted_at,submission_id=cf_submission where id=a.id;
end; $$;
revoke all on function public.start_training(text,uuid),public.training_status(),public.claim_training_check(),public.confirm_training_ac(uuid,bigint,timestamptz,text) from public,anon,authenticated,service_role;
grant execute on function public.start_training(text,uuid),public.training_status(),public.claim_training_check() to authenticated;
grant execute on function public.confirm_training_ac(uuid,bigint,timestamptz,text) to service_role;
commit;
