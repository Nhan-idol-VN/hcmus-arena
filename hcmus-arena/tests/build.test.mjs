import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from '../scripts/build.mjs';

test('Vercel build contains only public ESM assets and excludes operator credentials',async()=>{
  const path=await mkdtemp(join(tmpdir(),'arena-build-'));
  const output=pathToFileURL(path+sep);
  try{
    const env={VERCEL:'1',SUPABASE_URL:'https://staging.supabase.co',SUPABASE_PUBLISHABLE_KEY:'sb_publishable_staging',
      VERCEL_TOKEN:'operator-secret-sentinel',SUPABASE_SECRET_KEY:'another-private-sentinel'};
    await build(output,env);
    const files=await readdir(output);
    for(const name of files){
      if (!['catalog-2025.json','training-tags-2025.json','archive-2017-2019.json'].includes(name)) assert.match(name,/^[\w-]+\.(html|js|css|svg)$/);
      const content=await readFile(new URL(name,output),'utf8');
      assert.doesNotMatch(content,/operator-secret-sentinel|another-private-sentinel/);
      for(const [,file] of content.matchAll(/(?:from |import\()['"]\.\/([^'"]+\.js)['"]/g))assert.ok(files.includes(file),file);
    }
    const config=await readFile(new URL('config.js',output),'utf8');
    assert.match(config,/"mode":"live"/);
    await assert.rejects(build(output,{VERCEL:'1'}),/SUPABASE_URL/);
  }finally{await rm(path,{recursive:true,force:true});}
});

test('Vercel preview request includes only the static build under the target root and waits for READY',async()=>{
  const {deploy}=await import('../scripts/deploy.mjs');
  const dir=await mkdtemp(join(tmpdir(),'arena-deploy-'));
  const env={ARENA_MODE:'demo',VERCEL_TOKEN:'private-sentinel',VERCEL_ORG_ID:'team_test',VERCEL_PROJECT_ID:'prj_test'};
  const calls=[];
  const api=async(url,opts)=>{
    assert.equal(new URL(url).origin,'https://api.vercel.com');
    assert.equal(new URL(url).searchParams.get('teamId'),'team_test');
    assert.equal(opts.headers.Authorization,'Bearer private-sentinel');
    calls.push(url);
    if(url.includes('/projects/'))return Response.json({id:'prj_test',name:'arena',rootDirectory:'hcmus-arena'});
    if(opts.method==='POST'){
      const payload=JSON.parse(opts.body);
      assert.equal(payload.project,env.VERCEL_PROJECT_ID);
      assert.equal(payload.target,undefined);
      for(const f of payload.files){
        assert.match(f.file,/^hcmus-arena\/(public\/[\w.-]+|api\/check-ac\.mjs|vercel\.json)$/);
        assert.ok(!Buffer.from(f.data,'base64').toString().includes(env.VERCEL_TOKEN));
      }
      return Response.json({id:'dpl_test',url:'preview.example'});
    }
    return Response.json({readyState:calls.length>3?'READY':'BUILDING',url:'preview.example'});
  };
  try{
    assert.equal(await deploy(env,false,api,async()=>{},pathToFileURL(dir+sep)),'https://preview.example');
    assert.equal(calls.length,4);
  }finally{await rm(dir,{recursive:true,force:true});}
});
