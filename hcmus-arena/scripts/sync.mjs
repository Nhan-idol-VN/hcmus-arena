import {pathToFileURL} from 'node:url';
import {setTimeout as delay} from 'node:timers/promises';
import {publicConfig} from './config.mjs';
import {collectActivity} from '../api/check-ac.mjs';
export {selectSubmissions} from '../api/check-ac.mjs';
async function sync(){
 const {supabaseUrl}=publicConfig({...process.env,ARENA_MODE:'live'});
 const key=process.env.SUPABASE_SECRET_KEY;
 if(!key?.startsWith('sb_secret_'))throw Error('Set SUPABASE_SECRET_KEY.');
 async function rest(path,body){
  const response=await fetch(supabaseUrl+'/rest/v1/'+path,{method:body?'POST':'GET',headers:{apikey:key,'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(60000)});
  if(!response.ok)throw Error('Database request failed '+response.status);
  const text=await response.text();return text?JSON.parse(text):null;
 }
 const members=await rest('team_members?select=id,team_id&team_id=eq.00000000-0000-4000-8000-000000000001&cf_handle_verified_at=not.is.null&tracking_started_at=not.is.null');
 for(const m of members){
  let claim;
  do{
   claim=await rest('rpc/prepare_activity_sync',{team_key:m.team_id,member_key:m.id});
   if(claim.status==='cooldown')await delay(21000);
  }while(claim.status==='cooldown');
  if(claim.status!=='ready')throw Error('Member is not eligible for tracking');
  try{
   const batch=await collectActivity(claim);
   await rest('rpc/apply_live_activity',{lease_token:claim.token,verified_handle:claim.handle,batch});
  }catch(error){await rest('rpc/release_activity_sync',{lease_token:claim.token}).catch(()=>{});throw error;}
 }
 console.log('Synchronized verified members:',members.length);
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)await sync();
