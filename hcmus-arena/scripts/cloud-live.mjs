import {readFile,readdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {archiveSQL} from './export-cf2025-sql.mjs';

const env=process.env;
async function api(url,token,body,method=body?'POST':'GET',extra={}){
 const response=await fetch(url,{method,headers:{Authorization:'Bearer '+token,'Content-Type':'application/json',...extra},body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(120000)});
 if(!response.ok)throw Error(new URL(url).hostname+' returned '+response.status);
 return response.json();
}
const query=sql=>api('https://api.supabase.com/v1/projects/'+env.SUPABASE_PROJECT_REF+'/database/query',env.SUPABASE_ACCESS_TOKEN,{query:sql});
const admin=(path,body,method)=>api(env.SUPABASE_URL+'/auth/v1/admin/'+path,env.SUPABASE_SECRET_KEY,body,method,{apikey:env.SUPABASE_SECRET_KEY});
const accounts=[1,2,3].map(i=>{
 const username=(env['uername_'+i]||env['username_'+i]||'').trim().toLowerCase();
 const password=env['pass_'+i];
 if(!username||!password||password.length<6)throw Error('Check username and password at slot '+i);
 return {slot:i,email:createHash('sha256').update(username).digest('hex').slice(0,40)+'@members.arena.invalid',password};
});
if(new Set(accounts.map(a=>a.email)).size!==3)throw Error('Usernames must be distinct');
const tables=await query("select tablename from pg_tables where schemaname='public'");
console.log('Connected to database, public tables',tables.length);
const project=await api('https://api.vercel.com/v9/projects/'+env.VERCEL_PROJECT_ID+'?teamId='+env.VERCEL_ORG_ID,env.VERCEL_TOKEN);
console.log('Vercel project',project.name);
if(process.argv.includes('--domains')){
 const domains=await api('https://api.vercel.com/v9/projects/'+env.VERCEL_PROJECT_ID+'/domains?teamId='+env.VERCEL_ORG_ID,env.VERCEL_TOKEN);
 console.log('Project domains',domains.domains.map(d=>d.name));
}
if(process.argv.includes('--apply')){
 await query('create schema if not exists arena_ops; create table if not exists arena_ops.migrations(name text primary key,applied_at timestamptz default now());');
 const applied=await query('select name from arena_ops.migrations');
 const existing=new Set(applied.map(r=>r.name));
 const dir=new URL('../supabase/migrations/',import.meta.url);
 for(const name of (await readdir(dir)).sort()){
  if(existing.has(name))continue;
  // Existing installations predating this ledger require their functions to match before adoption.
  if(tables.some(t=>t.tablename==='teams')&&/^000[1-4]_/.test(name)){
   const signature=await query("select to_regprocedure('public.open_workspace()')::text as workspace,to_regprocedure('public.apply_member_sync(uuid,text,timestamp with time zone,jsonb)')::text as sync,to_regprocedure('public.workspace_snapshot()')::text as snapshot");
   if(!signature[0]?.workspace||!signature[0]?.sync||!signature[0]?.snapshot)throw Error('Existing database migration state needs inspection');
  }else await query(await readFile(new URL(name,dir),'utf8'));
  await query("insert into arena_ops.migrations(name) values ('"+name+"') on conflict do nothing");
  console.log('Migration ready',name);
 }
 if(!tables.some(t=>t.tablename==='teams'))await query(await readFile(new URL('../supabase/seed.sql',import.meta.url),'utf8'));
 for(const year of [2025,2013,2014,2017,2018,2019,2020,2021,2022,2023,2024])await query(await archiveSQL(year));
 console.log('Real catalog imported');
 const roster=await query("select id,member_order,auth_user_id from public.team_members where team_id='00000000-0000-4000-8000-000000000001' order by member_order");
 if(roster.length!==3)throw Error('Expected three roster slots');
 const users=(await admin('users?page=1&per_page=1000')).users;
 for(const a of accounts){
  let user=users.find(u=>u.email===a.email);
  const slot=roster.find(r=>r.member_order===a.slot);
  if(slot.auth_user_id&&slot.auth_user_id!==user?.id)throw Error('Slot already linked to a different account '+a.slot);
  if(user)user=await admin('users/'+user.id,{password:a.password,email_confirm:true},'PUT');
  else user=await admin('users',{email:a.email,password:a.password,email_confirm:true});
  if(!/^[0-9a-f-]{36}$/.test(user.id))throw Error('Invalid Auth user ID');
  await query("update public.team_members set auth_user_id='"+user.id+"' where id='"+slot.id+"' and (auth_user_id is null or auth_user_id='"+user.id+"')");
  console.log('Account configured for member',a.slot);
 }
 const counts=await query("select (select count(*) from public.contests where not is_demo) as contests,(select count(*) from public.problems where not is_demo) as problems");
 console.log('Database catalog',counts);
}
