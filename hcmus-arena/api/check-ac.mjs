export function selectSubmissions(page,member){
 const cutoff=Date.parse(member.tracking_started_at),handle=(member.handle||member.cf_handle).toLowerCase();
 return page.filter(s=>s.creationTimeSeconds*1000>=cutoff&&s.problem?.contestId&&s.problem?.index&&
  s.author?.members?.some(m=>m.handle.toLowerCase()===handle)).map(s=>({id:s.id,at:new Date(s.creationTimeSeconds*1000).toISOString(),
   problem:'cf:'+s.problem.contestId+':'+s.problem.index,contest_id:s.problem.contestId,problem_index:s.problem.index,
   name:s.problem.name,rating:s.problem.rating??null,verdict:s.verdict??null,participant_type:s.author.participantType}));
}

export async function collectActivity(claim,request=fetch,wait=ms=>new Promise(resolve=>setTimeout(resolve,ms))){
 const rows=new Map(),started=Date.now(),cutoff=Date.parse(claim.tracking_started_at);
 for(let page=0;page<5;page++){
  if(page)await wait(2200);
  const remaining=40000-(Date.now()-started);
  if(remaining<1000)throw Error('Codeforces scan incomplete');
  const params=new URLSearchParams({handle:claim.handle,from:String(page*1000+1),count:'1000'});
  const response=await request('https://codeforces.com/api/user.status?'+params,{signal:AbortSignal.timeout(Math.min(8000,remaining))});
  if(!response.ok)throw Error('Codeforces HTTP '+response.status);
  const body=await response.json();
  if(body.status!=='OK'||!Array.isArray(body.result))throw Error('Invalid Codeforces response');
  for(const row of selectSubmissions(body.result,claim))rows.set(row.id,row);
  if(body.result.length<1000||body.result.at(-1).creationTimeSeconds*1000<cutoff)return [...rows.values()];
 }
 throw Error('Codeforces scan incomplete; previous state retained');
}

export default async function handler(req,res){
 res.setHeader('Cache-Control','no-store');
 if(req.method!=='POST'){res.status(405).json({error:'POST required'});return;}
 const bearer=req.headers.authorization;
 if(!/^Bearer [A-Za-z0-9_.-]+$/.test(bearer||'')){res.status(401).json({error:'Sign in required'});return;}
 const base=process.env.SUPABASE_URL;
 async function rpc(name,body,service=false){
  const r=await fetch(base+'/rest/v1/rpc/'+name,{method:'POST',headers:{
   apikey:service?process.env.SUPABASE_SECRET_KEY:process.env.SUPABASE_PUBLISHABLE_KEY,
   ...(service?{}:{Authorization:bearer}),'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(15000)});
  if(!r.ok)throw Object.assign(Error('Workspace request failed'),{status:r.status});
  return r.json();
 }
 let claim;
 try{
  claim=await rpc('claim_activity_sync',{force_own:req.headers['x-arena-check']==='manual'});
  if(claim.status!=='ready'){res.status(200).json({status:claim.status});return;}
  const batch=await collectActivity(claim);
  const result=await rpc('apply_live_activity',{lease_token:claim.token,verified_handle:claim.handle,batch},true);
  res.status(200).json({status:result.accepted?'accepted':req.headers['x-arena-check']==='manual'&&claim.attempt?'pending':'synced'});
 }catch(e){
  if(claim?.token)await rpc('release_activity_sync',{lease_token:claim.token},true).catch(()=>{});
  res.status([401,403].includes(e.status)?e.status:503).json({error:'Could not verify acceptance. Please retry.'});}
}
