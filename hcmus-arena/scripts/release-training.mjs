import {readFile,writeFile,mkdir} from 'node:fs/promises';
const env=process.env;
async function query(sql){
 const response=await fetch('https://api.supabase.com/v1/projects/'+env.SUPABASE_PROJECT_REF+'/database/query',{
  method:'POST',headers:{Authorization:'Bearer '+env.SUPABASE_ACCESS_TOKEN,'Content-Type':'application/json'},
  body:JSON.stringify({query:sql}),signal:AbortSignal.timeout(120000)});
 if(!response.ok)throw Error('Database operation failed '+response.status);
 return response.json();
}
if(process.argv.includes('--apply')){
 const name=process.argv.includes('--cancel')?'0012_cancel_training.sql':process.argv.includes('--notify-all')?'0011_ac_notify_every_member.sql':process.argv.includes('--activity')?'0009_live_cf_activity.sql':process.argv.includes('--scope')?'0010_tracking_history_scope.sql':process.argv.includes('--duration')?'0008_ac_duration.sql':process.argv.includes('--history')?'0007_accepted_history.sql':'0006_training_attempts.sql';
 const applied=await query("select name from arena_ops.migrations where name='"+name+"'");
 if(!applied.length){
  await query(await readFile(new URL('../supabase/migrations/'+name,import.meta.url),'utf8'));
  await query("insert into arena_ops.migrations(name) values('"+name+"')");
 }
 console.log('Training migration ready');
}
console.log(await query("select c.is_demo,count(*) from public.problems p join public.contests c on c.id=p.contest_id group by c.is_demo"));
console.log(await query("select id,member_id,contest_id,started_at,finished_at,state from public.virtual_sessions order by started_at"));
if(process.argv.includes('--cleanup')){
 // Preserve a private rollback copy before removing sample catalog and known acceptance-test sessions.
 const backup=await query("select jsonb_build_object('contests',(select jsonb_agg(to_jsonb(c)) from contests c where is_demo),'problems',(select jsonb_agg(to_jsonb(p)) from problems p where is_demo),'sessions',(select jsonb_agg(to_jsonb(s)) from virtual_sessions s where state='completed' and finished_at-started_at<interval '2 minutes')) as data");
 await mkdir(new URL('../.local-backups/',import.meta.url),{recursive:true});
 await writeFile(new URL('../.local-backups/demo-cleanup-'+Date.now()+'.json',import.meta.url),JSON.stringify(backup),{mode:0o600});
 await query(`begin;
 delete from public.virtual_sessions where id in (
 '14f5e2f7-5163-452e-91d8-8040c872e095','499526b7-ce3f-4f63-9bdd-b6bc910ae4fa',
 '990fd9c1-6a48-46f5-82b6-f8af646e14fa','b05c9901-c983-44d9-b0e5-04682542ca69',
 'c9951dc4-ba0e-4dd3-88c6-77eead563b09','c64f133f-8bdd-48a7-a539-8c678a5b66db');
 delete from public.virtual_sessions where contest_id in(select id from public.contests where is_demo);
 delete from public.team_events where problem_id in(select id from public.problems where is_demo);
 delete from public.solved_problems where problem_id in(select id from public.problems where is_demo);
 delete from public.submissions where problem_id in(select id from public.problems where is_demo);
 delete from public.problems where is_demo;
 delete from public.contests where is_demo;
 commit;`);
 console.log('Sample catalog removed');
}
