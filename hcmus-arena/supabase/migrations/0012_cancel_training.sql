begin;

create function public.cancel_training(attempt_key uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare member_key uuid; a public.training_attempts;
begin
 select id into member_key from public.team_members where auth_user_id=auth.uid() for update;
 if member_key is null then raise exception 'No linked member' using errcode='42501'; end if;
 select * into a from public.training_attempts where id=attempt_key and member_id=member_key for update;
 if not found then raise exception 'Attempt unavailable' using errcode='42501'; end if;
 if a.state='active' then
  update public.training_attempts set state='abandoned',finished_at=clock_timestamp()
  where id=a.id returning * into a;
 end if;
 return to_jsonb(a);
end;
$$;

revoke all on function public.cancel_training(uuid) from public,anon,authenticated,service_role;
grant execute on function public.cancel_training(uuid) to authenticated;

commit;
