import {setTimeout as delay} from 'node:timers/promises';
const env=process.env;
async function query(sql){
 const response=await fetch('https://api.supabase.com/v1/projects/'+env.SUPABASE_PROJECT_REF+'/database/query',{
  method:'POST',headers:{Authorization:'Bearer '+env.SUPABASE_ACCESS_TOKEN,'Content-Type':'application/json'},
  body:JSON.stringify({query:sql}),signal:AbortSignal.timeout(120000)});
 if(!response.ok)throw Error('History database request failed '+response.status);
 return response.json();
}
const members=await query("select id,team_id,member_order,cf_handle,tracking_started_at from public.team_members where team_id='00000000-0000-4000-8000-000000000001' and cf_handle_verified_at is not null and tracking_started_at is not null order by member_order");
for(const member of members){
 const rows=new Map();
 let complete=false;
 for(let page=0;page<100;page++){
  let submissions;
  for(let attempt=0;attempt<3;attempt++){
   await delay(2300*2**attempt);
   try{
    const response=await fetch('https://codeforces.com/api/user.status?'+new URLSearchParams({handle:member.cf_handle,from:1+page*1000,count:1000}),{signal:AbortSignal.timeout(30000)});
    if(!response.ok)throw Error('Codeforces HTTP '+response.status);
    const body=await response.json();
    if(body.status!=='OK'||!Array.isArray(body.result))throw Error('Invalid Codeforces response');
    submissions=body.result;break;
   }catch(e){if(attempt===2)throw e;}
  }
  for(const s of submissions){
   if(s.creationTimeSeconds*1000<Date.parse(member.tracking_started_at)||s.verdict!=='OK'||!s.problem?.contestId||!s.author?.members?.some(m=>m.handle.toLowerCase()===member.cf_handle.toLowerCase()))continue;
   rows.set(s.id,{cf_submission_id:s.id,submitted_at:new Date(s.creationTimeSeconds*1000).toISOString(),
    contest_id:s.problem.contestId,problem_index:s.problem.index,name:s.problem.name,rating:s.problem.rating??null});
  }
  console.log('History member',member.member_order,'page',page+1,'accepted',rows.size);
  if(submissions.length<1000||submissions.at(-1).creationTimeSeconds*1000<Date.parse(member.tracking_started_at)){complete=true;break;}
 }
 if(!complete)throw Error('History window exceeded safety limit. Existing history retained.');
 let delimiter='$accepted$';const data=JSON.stringify([...rows.values()]);
 while(data.includes(delimiter))delimiter=delimiter.replace('$accepted','$accepted_');
 await query(`begin;
 select pg_advisory_xact_lock(hashtext('${member.id}'));
 delete from public.accepted_submission_history where member_id='${member.id}';
 insert into public.accepted_submission_history(team_id,member_id,cf_submission_id,submitted_at,contest_id,problem_index,name,rating)
 select '${member.team_id}','${member.id}',cf_submission_id,submitted_at,contest_id,problem_index,name,rating
 from jsonb_to_recordset(${delimiter}${data}${delimiter}::jsonb) x(cf_submission_id bigint,submitted_at timestamptz,contest_id bigint,problem_index text,name text,rating integer);
 commit;`);
 console.log('History saved for member',member.member_order,rows.size);
}
