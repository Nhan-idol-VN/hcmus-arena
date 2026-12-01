// Operator-provided identities. Confirm profiles before updating the roster.
const handles=process.argv.slice(2);
if(handles.length!==3||handles.some(h=>!/^[-A-Za-z0-9_.]{3,24}$/.test(h)))throw Error('Supply three Codeforces handles in member order.');
if(new Set(handles.map(h=>h.toLowerCase())).size!==3)throw Error('Handles must be distinct.');
const env=process.env;
const response=await fetch('https://codeforces.com/api/user.info?'+new URLSearchParams({handles:handles.join(';')}),{signal:AbortSignal.timeout(30000)});
if(!response.ok)throw Error('Codeforces profile verification failed '+response.status);
const payload=await response.json();
if(payload.status!=='OK'||payload.result?.length!==3)throw Error('Codeforces could not verify all handles.');
const profiles=handles.map(h=>payload.result.find(p=>p.handle.toLowerCase()===h.toLowerCase()));
if(profiles.some(p=>!p||!/^[-A-Za-z0-9_.]{3,24}$/.test(p.handle)))throw Error('Unexpected profile response.');
async function query(sql){
 const r=await fetch('https://api.supabase.com/v1/projects/'+env.SUPABASE_PROJECT_REF+'/database/query',{
  method:'POST',headers:{Authorization:'Bearer '+env.SUPABASE_ACCESS_TOKEN,'Content-Type':'application/json'},
  body:JSON.stringify({query:sql}),signal:AbortSignal.timeout(60000)});
 if(!r.ok)throw Error('Roster update failed '+r.status);
 return r.json();
}
const values=profiles.map((p,i)=>`(${i+1},'${p.handle}',${Number.isInteger(p.rating)?p.rating:'null'}::integer)`).join(',');
await query(`begin;
do $$ begin
 if (select count(*) from public.team_members where team_id='00000000-0000-4000-8000-000000000001' and auth_user_id is not null)<>3
 then raise exception 'Incomplete roster'; end if;
 if exists(select 1 from public.team_members m join(values ${values}) v(member_order,handle,rating)
 on m.member_order=v.member_order where m.team_id='00000000-0000-4000-8000-000000000001'
 and m.cf_handle is not null and lower(m.cf_handle)<>lower(v.handle))
 then raise exception 'Existing handle differs. Review history before changing identity.'; end if;
end $$;
update public.team_members m set cf_handle=v.handle,cf_handle_verified_at=coalesce(m.cf_handle_verified_at,now()),cf_rating=v.rating
from(values ${values}) v(member_order,handle,rating)
where m.team_id='00000000-0000-4000-8000-000000000001' and m.member_order=v.member_order;
commit;`);
console.log('Verified and linked',profiles.map((p,i)=>({member:i+1,handle:p.handle,rating:p.rating??null})));
