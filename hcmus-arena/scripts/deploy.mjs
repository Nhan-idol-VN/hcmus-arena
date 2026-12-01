import { readFile, readdir } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';
import { build } from './build.mjs';

export async function deploy(env, production, request=fetch, wait=delay, dir=new URL('../dist/',import.meta.url)) {
  const {VERCEL_TOKEN:token, VERCEL_ORG_ID:team, VERCEL_PROJECT_ID:project}=env;
  if(!token || !team || !project)throw Error('Set VERCEL_TOKEN, VERCEL_ORG_ID and VERCEL_PROJECT_ID.');
  await build(dir,{...env,VERCEL:'1'});
  async function api(path,body){
    const res=await request('https://api.vercel.com'+path+'?teamId='+encodeURIComponent(team),{
      method:body?'POST':'GET',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
      body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(30000)
    });
    if(!res.ok)throw Error('Vercel API returned '+res.status+' for '+path);
    return res.json();
  }
  const target=await api('/v9/projects/'+encodeURIComponent(project));
  if(target.id!==project)throw Error('Vercel project ID mismatch.');
  if(env.SUPABASE_SECRET_KEY){
    const settings=['SUPABASE_URL','SUPABASE_PUBLISHABLE_KEY','SUPABASE_SECRET_KEY'].map(key=>({
      key,value:env[key],type:'encrypted',target:['production','preview']
    }));
    const result=await request('https://api.vercel.com/v10/projects/'+encodeURIComponent(project)+'/env?upsert=true&teamId='+encodeURIComponent(team),{
      method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(settings)
    });
    if(!result.ok)throw Error('Could not configure private acceptance checker.');
  }
  const prefix=target.rootDirectory ? target.rootDirectory.replace(/\/$/,'')+'/' : '';
  const files=[];
  for(const name of await readdir(dir))files.push({file:prefix+'public/'+name,encoding:'base64',data:(await readFile(new URL(name,dir))).toString('base64')});
  files.push({file:prefix+'api/check-ac.mjs',encoding:'base64',data:(await readFile(new URL('../api/check-ac.mjs',import.meta.url))).toString('base64')});
  const {headers}=JSON.parse(await readFile(new URL('../vercel.json',import.meta.url),'utf8'));
  const staticConfig={framework:null,buildCommand:'',installCommand:'',outputDirectory:'public',headers,
    functions:{'api/check-ac.mjs':{maxDuration:60}}};
  files.push({file:prefix+'vercel.json',encoding:'base64',data:Buffer.from(JSON.stringify(staticConfig)).toString('base64')});
  const deployment=await api('/v13/deployments',{name:target.name,project,files,...(production?{target:'production'}:{})});
  console.log('Deployment created: https://'+deployment.url);
  for(let attempt=0;attempt<120;attempt++){
    const result=await api('/v13/deployments/'+encodeURIComponent(deployment.id));
    if(result.readyState==='READY')return 'https://'+result.url;
    if(['ERROR','CANCELED'].includes(result.readyState))throw Error('Deployment '+result.readyState);
    await wait(5000);
  }
  throw Error('Vercel is still processing deployment '+deployment.id+'. Check its status before retrying.');
}
if(import.meta.url===pathToFileURL(process.argv[1]).href){
  const args=process.argv.slice(2);
  if(args.length>1 || (args.length && args[0]!=='--production'))throw Error('Expected no argument or --production.');
  console.log('Ready:',await deploy(process.env,args.includes('--production')));
}
