begin;

-- Accepted problems notify the solver as well as their teammates.
create or replace function public.notify_team_event() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.notifications(team_id,event_id,recipient_member_id)
    select new.team_id,new.id,id from public.team_members
    where team_id=new.team_id and (new.kind='accepted' or id<>new.actor_member_id)
    on conflict do nothing;
  return new;
end;
$$;

-- Fill only missing recipients for tracked AC events; preserve existing read status.
insert into public.notifications(team_id,event_id,recipient_member_id)
select e.team_id,e.id,r.id from public.team_events e
join public.team_members actor on actor.id=e.actor_member_id and actor.team_id=e.team_id
join public.team_members r on r.team_id=e.team_id
where e.kind='accepted' and e.occurred_at>=actor.tracking_started_at
on conflict do nothing;

commit;
