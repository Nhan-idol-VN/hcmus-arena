begin;
create table public.accepted_submission_history (
 team_id uuid not null,member_id uuid not null,cf_submission_id bigint not null,submitted_at timestamptz not null,
 contest_id bigint not null,problem_index text not null,name text not null,rating integer,
 primary key(member_id,cf_submission_id),foreign key(team_id,member_id) references public.team_members(team_id,id) on delete cascade
);
alter table public.accepted_submission_history enable row level security;
revoke all on public.accepted_submission_history from anon,authenticated;
grant all on public.accepted_submission_history to service_role;
create index history_team_time_idx on public.accepted_submission_history(team_id,submitted_at desc,member_id desc,cf_submission_id desc);
create index submissions_team_accepted_time_idx on public.submissions(team_id,submitted_at desc,member_id desc,cf_submission_id desc) where verdict='OK';
create function public.accepted_history(page_size integer default 10,before_time timestamptz default null,before_member uuid default null,before_submission bigint default null) returns jsonb
language sql stable security definer set search_path='' as $$
 with own_team as (select team_id from public.team_members where auth_user_id=auth.uid()),
 source_rows as (
  select s.member_id,m.member_order,s.problem_id,s.cf_submission_id,s.submitted_at,p.rating,
   c.cf_contest_id as contest_id,p.problem_index,p.name,0 as priority
  from public.submissions s join public.team_members m on m.id=s.member_id join public.problems p on p.id=s.problem_id
  join public.contests c on c.id=p.contest_id
  where s.team_id in(select team_id from own_team) and s.verdict='OK' and s.submitted_at>=m.tracking_started_at
  union all
  select h.member_id,m.member_order,'cf:'||h.contest_id||':'||h.problem_index,h.cf_submission_id,h.submitted_at,h.rating,
   h.contest_id,h.problem_index,h.name,1 as priority
  from public.accepted_submission_history h join public.team_members m on m.id=h.member_id
  where h.team_id in(select team_id from own_team)
 ), deduplicated as (
  select distinct on(member_id,cf_submission_id) member_id,member_order,problem_id,cf_submission_id,submitted_at,rating,contest_id,problem_index,name
  from source_rows order by member_id,cf_submission_id,priority
 ), entries as (
  select * from deduplicated s
  where before_time is null or (s.submitted_at,s.member_id,s.cf_submission_id)<(before_time,before_member,before_submission)
  order by s.submitted_at desc,s.member_id desc,s.cf_submission_id desc
  limit greatest(1,least(page_size,100))+1
 ), page as (select * from entries order by submitted_at desc,member_id desc,cf_submission_id desc limit greatest(1,least(page_size,100)))
 select jsonb_build_object('rows',coalesce((select jsonb_agg(to_jsonb(p) order by submitted_at desc,member_id desc,cf_submission_id desc) from page p),'[]'::jsonb),
 'has_more',(select count(*)>greatest(1,least(page_size,100)) from entries));
$$;
revoke all on function public.accepted_history(integer,timestamptz,uuid,bigint) from public,anon,service_role;
grant execute on function public.accepted_history(integer,timestamptz,uuid,bigint) to authenticated;
commit;
