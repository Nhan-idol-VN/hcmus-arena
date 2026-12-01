import {randomUUID} from 'node:crypto';
import {mkdir,writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';

export const TEAM_ID='00000000-0000-4000-8000-000000000001';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function resetProgressSQL(team,id){
 if(!uuid.test(team)||!uuid.test(id))throw Error('Expected UUID team and reset IDs.');
 return `begin;
 set local lock_timeout='10s';
 lock table public.cf_activity_lease,public.team_members,public.training_attempts,
 public.submissions,public.solved_problems,public.accepted_submission_history,
 public.team_events,public.notifications,public.sync_state,public.cf_activity_state in exclusive mode;
 create schema if not exists arena_ops;
 create table if not exists arena_ops.progress_resets(
  id uuid primary key,team_id uuid not null,reset_at timestamptz not null,backup jsonb not null
 );
 revoke all on arena_ops.progress_resets from public,anon,authenticated,service_role;
 do $$begin
  if (select count(*) from public.team_members where team_id='${team}')<>3 then raise exception 'Expected three members'; end if;
  if exists(select 1 from arena_ops.progress_resets where id='${id}') then raise exception 'Reset already applied'; end if;
 end$$;
 insert into arena_ops.progress_resets(id,team_id,reset_at,backup)
 select '${id}','${team}',clock_timestamp(),jsonb_build_object(
  'members',(select coalesce(jsonb_agg(to_jsonb(m)),'[]') from public.team_members m where team_id='${team}'),
  'submissions',(select coalesce(jsonb_agg(to_jsonb(s)),'[]') from public.submissions s where team_id='${team}'),
  'solved_problems',(select coalesce(jsonb_agg(to_jsonb(s)),'[]') from public.solved_problems s where team_id='${team}'),
  'accepted_submission_history',(select coalesce(jsonb_agg(to_jsonb(h)),'[]') from public.accepted_submission_history h where team_id='${team}'),
  'training_attempts',(select coalesce(jsonb_agg(to_jsonb(a)),'[]') from public.training_attempts a join public.team_members m on m.id=a.member_id where m.team_id='${team}'),
  'team_events',(select coalesce(jsonb_agg(to_jsonb(e)),'[]') from public.team_events e where team_id='${team}' and kind='accepted'),
  'notifications',(select coalesce(jsonb_agg(to_jsonb(n)),'[]') from public.notifications n join public.team_events e on e.id=n.event_id where e.team_id='${team}' and e.kind='accepted'),
  'sync_state',(select coalesce(jsonb_agg(to_jsonb(s)),'[]') from public.sync_state s join public.team_members m on m.id=s.member_id where m.team_id='${team}'),
  'cf_activity_state',(select coalesce(jsonb_agg(to_jsonb(s)),'[]') from public.cf_activity_state s join public.team_members m on m.id=s.member_id where m.team_id='${team}'),
  'cf_activity_lease',(select coalesce(jsonb_agg(to_jsonb(l)),'[]') from public.cf_activity_lease l where team_id='${team}')
 );
 delete from public.cf_activity_lease where team_id='${team}';
 delete from public.cf_activity_state where member_id in(select id from public.team_members where team_id='${team}');
 delete from public.sync_state where member_id in(select id from public.team_members where team_id='${team}');
 delete from public.training_attempts where member_id in(select id from public.team_members where team_id='${team}');
 delete from public.team_events where team_id='${team}' and kind='accepted';
 delete from public.accepted_submission_history where team_id='${team}';
 delete from public.solved_problems where team_id='${team}';
 delete from public.submissions where team_id='${team}';
 alter table public.team_members disable trigger prevent_tracking_reset;
 update public.team_members set tracking_started_at=(select reset_at from arena_ops.progress_resets where id='${id}') where team_id='${team}';
 alter table public.team_members enable trigger prevent_tracking_reset;
 commit;
 select id,team_id,reset_at,backup from arena_ops.progress_resets where id='${id}';`;
}

async function query(sql){
 const res=await fetch('https://api.supabase.com/v1/projects/'+process.env.SUPABASE_PROJECT_REF+'/database/query',{
  method:'POST',headers:{Authorization:'Bearer '+process.env.SUPABASE_ACCESS_TOKEN,'Content-Type':'application/json'},
  body:JSON.stringify({query:sql}),signal:AbortSignal.timeout(120000)});
 if(!res.ok)throw Error('Database request failed '+res.status);
 return res.json();
}
async function main(){
 if(!process.env.SUPABASE_PROJECT_REF||!process.env.SUPABASE_ACCESS_TOKEN)throw Error('Supabase operator configuration required.');
 if(!process.argv.includes('--apply')){
  const counts=await query(`select m.member_order,
   (select count(*) from public.submissions s where s.member_id=m.id) as submissions,
   (select count(*) from public.accepted_submission_history h where h.member_id=m.id) as accepted_history,
   (select count(*) from public.training_attempts a where a.member_id=m.id) as random_attempts
   from public.team_members m where team_id='${TEAM_ID}' order by member_order`);
  console.log(JSON.stringify({mode:'read-only',members:counts}));return;
 }
 const id=randomUUID(),dir=new URL('../.local-backups/',import.meta.url);
 await mkdir(dir,{recursive:true});
 const file=new URL('progress-reset-'+id+'.json',dir);
 await writeFile(file,JSON.stringify({id,team_id:TEAM_ID,status:'requested'}),{mode:0o600,flag:'wx'});
 const [result]=await query(resetProgressSQL(TEAM_ID,id));
 await writeFile(file,JSON.stringify({...result,status:'applied'}),{mode:0o600});
 console.log(JSON.stringify({id,reset_at:result.reset_at,backup:file.pathname,archived:Object.fromEntries(Object.entries(result.backup).map(([k,v])=>[k,v.length]))}));
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)main().catch(error=>{console.error(error.message);process.exitCode=1;});
