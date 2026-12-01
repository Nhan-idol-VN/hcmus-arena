begin;

-- Resolve identity from the signed JWT. A trusted operator pre-links each slot.
create function public.open_workspace() returns uuid
language plpgsql security definer set search_path = '' as $$
declare slot uuid;
begin
  select id into slot from public.team_members where auth_user_id = auth.uid() for update;
  if slot is null then raise exception 'No linked roster slot' using errcode = '42501'; end if;
  update public.team_members set tracking_started_at = now()
    where id = slot and tracking_started_at is null;
  return slot;
end;
$$;

-- Existing events and future trusted imports share the same recipient rule.
create function public.notify_team_event() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.notifications(team_id,event_id,recipient_member_id)
    select new.team_id,new.id,id from public.team_members
    where team_id = new.team_id and id <> new.actor_member_id
    on conflict do nothing;
  return new;
end;
$$;
create trigger notify_team after insert on public.team_events
for each row execute function public.notify_team_event();

-- Each state transition and its immutable event commit together.
create function public.virtual_event() returns trigger
language plpgsql security definer set search_path = '' as $$
declare event_kind text;
begin
  if tg_op = 'INSERT' and new.state = 'active' then event_kind := 'contest_started';
  elsif tg_op = 'UPDATE' and old.state = 'active' and new.state = 'completed' then event_kind := 'contest_finished';
  else return new;
  end if;
  insert into public.team_events(team_id, actor_member_id, kind, contest_id, session_id, occurred_at, dedupe_key)
  values (new.team_id, new.member_id, event_kind, new.contest_id, new.id,
    coalesce(new.finished_at,new.started_at), 'virtual:' || new.id || ':' || event_kind)
  on conflict(team_id,dedupe_key) do nothing;
  return new;
end;
$$;
create trigger virtual_event after insert or update of state on public.virtual_sessions
for each row execute function public.virtual_event();

create function public.expire_workspace_sessions() returns void
language sql security definer set search_path = '' as $$
  update public.virtual_sessions s set state = 'completed', finished_at = s.ends_at
  where s.team_id = (select team_id from public.team_members where auth_user_id = auth.uid())
    and s.state = 'active' and s.ends_at <= now() and not s.rated;
$$;

create function public.start_practice(contest_key text, request_id uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare m public.team_members; duration integer;
begin
  select * into strict m from public.team_members where auth_user_id = auth.uid() for update;
  if exists (select 1 from public.virtual_sessions where id = request_id and member_id = m.id and contest_id = contest_key)
    then return request_id; end if;
  select duration_seconds into strict duration from public.contests where id = contest_key and is_demo and source='cf';
  update public.virtual_sessions set state='completed', finished_at=ends_at
    where member_id=m.id and state='active' and ends_at <= now() and not rated;
  insert into public.virtual_sessions(id,team_id,member_id,contest_id,started_at,ends_at)
    values(request_id,m.team_id,m.id,contest_key,now(),now()+make_interval(secs=>duration));
  return request_id;
end;
$$;
create function public.finish_practice(session_key uuid) returns void
language sql security definer set search_path = '' as $$
  update public.virtual_sessions set state='completed', finished_at=least(now(),ends_at)
    where id=session_key and member_id=(select id from public.team_members where auth_user_id=auth.uid())
      and state='active' and not rated;
$$;

revoke all on function public.open_workspace(),public.expire_workspace_sessions(),public.start_practice(text,uuid),public.finish_practice(uuid),
  public.notify_team_event(),public.virtual_event() from public,anon,authenticated,service_role;
grant execute on function public.open_workspace(),public.expire_workspace_sessions(),public.start_practice(text,uuid),public.finish_practice(uuid) to authenticated;
commit;
