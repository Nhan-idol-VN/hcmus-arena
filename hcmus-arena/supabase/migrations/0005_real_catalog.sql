begin;
create view public.catalog_contests with (security_invoker=true) as
 select cf_contest_id as id,name,kind,contest_year as year,duration_seconds/60 as duration_minutes,source from public.contests where not is_demo and source='cf';
create view public.catalog_problems with (security_invoker=true) as
 select p.id,c.cf_contest_id as contest_id,p.problem_index as index,p.name,p.rating,c.contest_year as year,p.official_tags,c.source,
 coalesce((select array_agg(distinct t.label order by t.label) from public.problem_tags pt join public.tags t on t.id=pt.tag_id where pt.problem_id=p.id and pt.review_status='approved'),array[]::text[]) as custom_tags
 from public.problems p join public.contests c on c.id=p.contest_id where not p.is_demo and not c.is_demo and c.source='cf';


grant select on public.catalog_contests,public.catalog_problems to anon,authenticated;
create or replace function public.start_practice(contest_key text, request_id uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare m public.team_members; duration integer;
begin
  select * into strict m from public.team_members where auth_user_id = auth.uid() for update;
  if exists (select 1 from public.virtual_sessions where id = request_id and member_id = m.id and contest_id = contest_key)
    then return request_id; end if;
  select duration_seconds into strict duration from public.contests where id = contest_key and source='cf';
  update public.virtual_sessions set state='completed', finished_at=ends_at
    where member_id=m.id and state='active' and ends_at <= now() and not rated;
  insert into public.virtual_sessions(id,team_id,member_id,contest_id,started_at,ends_at)
    values(request_id,m.team_id,m.id,contest_key,now(),now()+make_interval(secs=>duration));
  return request_id;
end;
$$;
create or replace function public.apply_member_sync(slot uuid, verified_handle text, previous_sync timestamptz, batch jsonb)
returns void language plpgsql security invoker set search_path='' as $$
declare m public.team_members; last_sync timestamptz;
begin
  select * into strict m from public.team_members where id=slot for update;
  if m.cf_handle_verified_at is null or lower(m.cf_handle) is distinct from lower(verified_handle)
    or m.tracking_started_at is null then raise exception 'Member not eligible for sync'; end if;
  select last_success_at into last_sync from public.sync_state where member_id=slot;
  if last_sync is distinct from previous_sync then raise exception 'Concurrent sync; retry with a fresh snapshot'; end if;

  insert into public.submissions(team_id,member_id,cf_submission_id,problem_id,submitted_at,verdict,participant_type)
    select m.team_id,slot,b.id,p.id,b.at,b.verdict,b.participant_type from
      jsonb_to_recordset(batch) b(id bigint,problem text,at timestamptz,verdict text,participant_type text)
      join public.problems p on p.id=b.problem
    where b.at>=m.tracking_started_at
    on conflict(member_id,cf_submission_id) do update set verdict=excluded.verdict,participant_type=excluded.participant_type;

  -- Rejudge reconciliation is limited to problems observed in this batch.
  delete from public.solved_problems s where s.member_id=slot
    and exists(select 1 from jsonb_array_elements(batch) b where b->>'problem'=s.problem_id)
    and not exists(select 1 from public.submissions x where x.member_id=slot and x.problem_id=s.problem_id
      and x.verdict='OK' and x.submitted_at>=m.tracking_started_at);
  insert into public.solved_problems(team_id,member_id,problem_id,first_ac_submission_id,first_ac_at,rating_at_solve)
    select distinct on (b.problem) m.team_id,slot,b.problem,b.id,b.at,b.rating from
      jsonb_to_recordset(batch) b(id bigint,problem text,at timestamptz,verdict text,rating integer)
      join public.problems p on p.id=b.problem
    where b.at>=m.tracking_started_at and b.verdict='OK'
    order by b.problem,b.at,b.id
    on conflict(member_id,problem_id) do update set first_ac_submission_id=excluded.first_ac_submission_id,
      first_ac_at=excluded.first_ac_at,rating_at_solve=case when solved_problems.first_ac_submission_id=excluded.first_ac_submission_id
      then solved_problems.rating_at_solve else excluded.rating_at_solve end;

  delete from public.team_events e where e.actor_member_id=slot and e.kind='accepted'
    and exists(select 1 from jsonb_array_elements(batch) b where b->>'problem'=e.problem_id)
    and not exists(select 1 from public.solved_problems s where s.member_id=slot and s.problem_id=e.problem_id);
  insert into public.team_events(team_id,actor_member_id,kind,problem_id,occurred_at,dedupe_key)
    select m.team_id,slot,'accepted',s.problem_id,s.first_ac_at,'ac:'||slot||':'||s.problem_id
    from public.solved_problems s where s.member_id=slot
    on conflict(team_id,dedupe_key) do update set occurred_at=excluded.occurred_at
      where team_events.occurred_at<>excluded.occurred_at;
  insert into public.sync_state(member_id,last_attempt_at,last_success_at,status)
    values(slot,clock_timestamp(),clock_timestamp(),'ok')
    on conflict(member_id) do update set last_attempt_at=excluded.last_attempt_at,last_success_at=excluded.last_success_at,status='ok';
end;
$$;

commit;
