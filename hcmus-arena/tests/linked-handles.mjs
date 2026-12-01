import assert from 'node:assert/strict';
import {createClient} from '../public/auth.js';
import {publicConfig} from '../scripts/config.mjs';
const expected=['NhaVanVietCode','HTTi','_minhduccp'];
const config=publicConfig({...process.env,ARENA_MODE:'live'});
const origin=process.env.ARENA_TEST_URL||'https://hcmus-arena-staging.vercel.app';
for(let i=1;i<=3;i++){
 const values=new Map();
 const storage={getItem:k=>values.get(k),setItem:(k,v)=>values.set(k,v),removeItem:k=>values.delete(k)};
 const client=createClient(config,storage);
 try{
  await client.signIn(process.env['uername_'+i]||process.env['username_'+i],process.env['pass_'+i]);
  const own=await client.rpc('open_workspace');
  const snapshot=await client.rpc('workspace_snapshot');
  assert.equal(snapshot.members.find(m=>m.id===own).member_order,i);
  for(const member of snapshot.members){
   assert.equal(member.cf_handle,expected[member.member_order-1]);
   assert.ok(member.cf_handle_verified_at);
  }
  const session=JSON.parse([...values.values()][0]);
  const response=await fetch(origin+'/api/check-ac',{method:'POST',headers:{Authorization:'Bearer '+session.access},signal:AbortSignal.timeout(65000)});
  assert.equal(response.status,200);
  const body=await response.json();
  assert.ok(['idle','cooldown','pending','accepted','synced'].includes(body.status));
  console.log('Member',i,'linked profile and hosted AC checker passed:',body.status);
 }finally{await client.signOut();}
}
