import test from 'node:test';
import assert from 'node:assert/strict';
import { createClient,accountEmail,authStorageKey,persistentSessionStorage } from '../public/auth.js';
import { publicConfig } from '../scripts/config.mjs';

test('OTP uses existing accounts, refresh coalesces, logout clears the session', async () => {
  const store = new Map(), calls = [];
  const storage = {getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)};
  const config = publicConfig({SUPABASE_URL:'https://test.supabase.co',SUPABASE_PUBLISHABLE_KEY:'sb_publishable_test'});
  const client = createClient(config,storage,async(url,opts)=>{
    calls.push({url,opts});
    const tokens = {access_token:'access',refresh_token:'refresh',expires_in:url.includes('verify') ? 1 : 3600};
    return Response.json(url.includes('/auth/v1/') ? tokens : []);
  });
  await client.sendCode('test@example.org');
  assert.equal(JSON.parse(calls[0].opts.body).create_user,false);
  await client.verifyCode('test@example.org','123456');
  await Promise.all([client.rest('teams'),client.rest('teams')]);
  assert.equal(calls.filter(x=>x.url.includes('grant_type=refresh_token')).length,1);
  assert.equal(calls.at(-1).opts.headers.Authorization,'Bearer access');
  await client.signOut();
  assert.equal(client.signedIn,false);
  assert.equal(store.size,0);
});

const authConfig={supabaseUrl:'https://test.supabase.co',supabasePublishableKey:'sb_publishable_test'};
function memoryStorage(){
 const map=new Map();
 return {getItem:k=>map.get(k)||null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};
}
const seedSession=(storage,extra={})=>storage.setItem(authStorageKey(authConfig),JSON.stringify({access:'old-access',refresh:'old-refresh',expires:Date.now()-1,userId:'member-1',...extra}));

test('stored login restores in a new client without retaining a password',async()=>{
 const storage=memoryStorage();
 const client=createClient(authConfig,storage,async()=>Response.json({access_token:'access',refresh_token:'refresh',expires_in:3600,user:{id:'member-1'}}));
 await client.signIn('member','secret-test-password');
 assert.ok(!storage.getItem(authStorageKey(authConfig)).includes('secret-test-password'));
 const reopened=createClient(authConfig,storage,async(url,opts)=>{assert.ok(url.includes('/rest/v1/'));assert.equal(opts.headers.Authorization,'Bearer access');return Response.json([]);});
 assert.equal(reopened.signedIn,true);assert.equal(reopened.identity,'member-1');
 await reopened.rest('teams');
});

test('legacy tab session migrates once and cannot resurrect an explicit logout',()=>{
 const local=memoryStorage(),legacy=memoryStorage();seedSession(legacy);
 assert.equal(persistentSessionStorage(authConfig,local,legacy),local);
 assert.ok(local.getItem(authStorageKey(authConfig)));assert.equal(legacy.getItem(authStorageKey(authConfig)),null);
 local.removeItem(authStorageKey(authConfig));seedSession(legacy);
 persistentSessionStorage(authConfig,local,legacy);
 assert.equal(local.getItem(authStorageKey(authConfig)),null);
 const existing=memoryStorage();seedSession(existing,{userId:'member-2'});seedSession(legacy);
 persistentSessionStorage(authConfig,existing,legacy);
 assert.equal(JSON.parse(existing.getItem(authStorageKey(authConfig))).userId,'member-2');
});

test('two clients serialize shared refresh and reread the persisted tokens',async()=>{
 const storage=memoryStorage();seedSession(storage);
 let tail=Promise.resolve(),refreshes=0;
 const locks={request:(_key,_options,work)=>{const result=tail.then(work);tail=result.catch(()=>{});return result;}};
 const request=async(url,opts)=>{
  if(url.includes('refresh_token')){refreshes++;assert.equal(JSON.parse(opts.body).refresh_token,'old-refresh');return Response.json({access_token:'renewed',refresh_token:'rotated',expires_in:3600,user:{id:'member-1'}});}
  assert.equal(opts.headers.Authorization,'Bearer renewed');return Response.json([]);
 };
 const first=createClient(authConfig,storage,request,{locks}),second=createClient(authConfig,storage,request,{locks});
 await Promise.all([first.rest('teams'),second.rest('teams'),first.rest('bookmarks')]);
 assert.equal(refreshes,1);
});

test('temporary refresh failure keeps the login, revoked refresh clears it',async()=>{
 for(const status of [503,400]){
  const storage=memoryStorage();seedSession(storage);
  const client=createClient(authConfig,storage,async()=>new Response(null,{status}));
  await assert.rejects(client.rest('teams'),err=>err.status===status);
  assert.equal(client.signedIn,status===503);
 }
});

test('a rejected access token refreshes and retries a request once',async()=>{
 const storage=memoryStorage();seedSession(storage,{expires:Date.now()+3600000});
 let reads=0,refreshes=0;
 const client=createClient(authConfig,storage,async(url,opts)=>{
  if(url.includes('refresh_token')){refreshes++;return Response.json({access_token:'renewed',refresh_token:'rotated',expires_in:3600});}
  reads++;return opts.headers.Authorization==='Bearer renewed'?Response.json([]):new Response(null,{status:401});
 });
 await client.rest('teams');assert.equal(reads,2);assert.equal(refreshes,1);assert.equal(client.signedIn,true);
});

test('an in-flight refresh cannot restore a signed-out session',async()=>{
 const storage=memoryStorage();seedSession(storage);
 let complete,started;
 const seen=new Promise(resolve=>{started=resolve;});
 const client=createClient(authConfig,storage,async()=>{started();return new Promise(resolve=>{complete=resolve;});});
 const pending=client.rest('teams');await seen;
 storage.removeItem(authStorageKey(authConfig));
 complete(Response.json({access_token:'late',refresh_token:'late-refresh',expires_in:3600}));
 await assert.rejects(pending,err=>err.status===401);assert.equal(client.signedIn,false);
});

test('an old operation cannot continue using another account after a shared login changes',async()=>{
 const storage=memoryStorage();seedSession(storage);
 let complete,started;
 const seen=new Promise(resolve=>{started=resolve;});
 const client=createClient(authConfig,storage,async url=>{
  assert.ok(url.includes('refresh_token'));started();return new Promise(resolve=>{complete=resolve;});
 });
 const pending=client.rest('bookmarks');await seen;
 seedSession(storage,{access:'other-account',refresh:'other-refresh',expires:Date.now()+3600000,userId:'member-2'});
 complete(Response.json({access_token:'stale',refresh_token:'stale-refresh',expires_in:3600}));
 await assert.rejects(pending,err=>err.status===403);
 assert.equal(client.identity,'member-2');assert.equal(client.signedIn,true);
});
test('live configuration fails closed and exposes only allowlisted fields',()=>{
  assert.throws(()=>publicConfig({VERCEL:'1'}));
  assert.throws(()=>publicConfig({SUPABASE_URL:'https://test.supabase.co',SUPABASE_PUBLISHABLE_KEY:'sb_secret_example'}));
  assert.deepEqual(Object.keys(publicConfig({VERCEL_TOKEN:'private'})).sort(),['mode','supabasePublishableKey','supabaseUrl']);
});

test('username password login uses normalized identity and Supabase token endpoint',async()=>{
 const store=new Map();
 const storage={getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)};
 const client=createClient({supabaseUrl:'https://test.supabase.co',supabasePublishableKey:'sb_publishable_test'},storage,async(url,opts)=>{
  assert.ok(url.endsWith('/auth/v1/token?grant_type=password'));
  const body=JSON.parse(opts.body);
  assert.equal(body.email,await accountEmail('Member'));
  assert.equal(body.password,'test-password');
  return Response.json({access_token:'access',refresh_token:'refresh',expires_in:3600});
 });
 assert.equal(await accountEmail(' Member '),await accountEmail('member'));
 await client.signIn('Member','test-password');
 assert.equal(client.signedIn,true);
});
