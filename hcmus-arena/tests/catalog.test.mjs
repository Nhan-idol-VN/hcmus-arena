import test from 'node:test';
import assert from 'node:assert/strict';
import { loadCatalog, loadLiveCatalog, mergeTrainingArchive } from '../public/catalog.js';
import { readFile } from 'node:fs/promises';
import { PROBLEMS, CONTESTS } from './fixtures/data.js';

test('catalog validates both Supabase views and falls back only to labeled sample data',async()=>{
  const config={supabaseUrl:'https://example.supabase.co',supabasePublishableKey:'sb_publishable_test'};
  const problems=PROBLEMS.map(p=>({...p,contest_id:p.contestId,official_tags:p.officialTags,custom_tags:p.customTags}));
  const contests=CONTESTS.map(c=>({...c,source:'cf',duration_minutes:c.duration}));
  const fetchCatalog=async url=>Response.json(url.includes('problems')?problems:contests);
  assert.equal((await loadCatalog(config,fetchCatalog)).source,'Supabase sample catalog');
  problems[0].custom_tags=null;
  assert.match((await loadCatalog(config,fetchCatalog)).source,/unavailable/);
  assert.match((await loadCatalog(config,async()=>new Response(null,{status:503}))).source,/unavailable/);
  assert.match((await loadCatalog({...config,supabasePublishableKey:'sb_secret_test'},()=>assert.fail())).source,/invalid/);
});

test('live startup uses only catalog IDs for archived rows and retains database-only imports',async()=>{
  const config={mode:'live',supabaseUrl:'https://example.supabase.co',supabasePublishableKey:'sb_publishable_test'};
  const current=JSON.parse(await readFile(new URL('../public/catalog-2025.json',import.meta.url),'utf8'));
  let extra=false,details=0;
  const request=async input=>{
    const url=new URL(input);
    if(url.protocol==='file:')return new Response(await readFile(url));
    const problems=url.pathname.endsWith('/catalog_problems');
    if(url.searchParams.get('select')==='id'){
      const ids=problems?current.problems.map(p=>p.id):current.contests.map(c=>c.cf_contest_id);
      if(extra)ids.push(problems?'cf:4:A':4);
      const offset=Number(url.searchParams.get('offset'));
      const page=ids.slice(offset,offset+200);
      return Response.json(page.map(id=>({id})),{headers:{'Content-Range':offset+'-'+(offset+page.length-1)+'/'+ids.length}});
    }
    details++;
    return Response.json(problems?[{id:'cf:4:A',contest_id:4,index:'A',source:'cf',name:'Watermelon',year:2010,rating:800,official_tags:[],custom_tags:[]}]:
      [{id:4,source:'cf',name:'Round 4',year:2010,duration_minutes:120}]);
  };
  const archive=await loadLiveCatalog(config,request);
  assert.ok(archive.problems.some(p=>p.year===2024));
  assert.equal(details,0);
  extra=true;
  const combined=await loadLiveCatalog(config,request);
  assert.equal(details,2);
  assert.equal(combined.problems.length,archive.problems.length+1);
  assert.equal(combined.contests.length,archive.contests.length+1);
  assert.ok(combined.problems.find(p=>p.id==='cf:2149:G').skills.has('skill:misra_gries'));
});

test('2025 contest slots, reviewed training topics and evidence agree with the dictionary',async()=>{
  const read=async path=>JSON.parse(await readFile(new URL(path,import.meta.url),'utf8'));
  const [archive,reviews,dictionary]=await Promise.all([
    read('../public/catalog-2025.json'),read('../public/training-tags-2025.json'),read('../../dictionary.json')
  ]);
  assert.equal(reviews.dictionary_version,dictionary.version);
  const problems=new Set(archive.problems.map(p=>p.id));
  const contests=new Set(archive.contests.map(c=>c.id));
  const allowed=new Set(dictionary.tags.filter(t=>t.selectable).map(t=>t.id));
  assert.equal(contests.size,123);
  assert.equal(problems.size,837);
  assert.equal(archive.contest_problems.length,902);
  assert.deepEqual(new Set(Object.keys(reviews.problems)),problems);
  const slots=new Set();
  for(const s of archive.contest_problems){
    assert.ok(contests.has(s.contest_id)&&problems.has(s.problem_id));
    const id=s.contest_id+':'+s.problem_index;
    assert.ok(!slots.has(id));slots.add(id);
  }
  for(const r of Object.values(reviews.problems)){
    assert.equal(r.status==='reviewed',r.assignments.some(a=>a.method==='solution_review'));
    const skills=new Set();
    for(const a of r.assignments){
      assert.ok(allowed.has(a.tag_id)&&!skills.has(a.tag_id));skills.add(a.tag_id);
      assert.ok(a.reason.trim()&&r.sources.includes(a.source_url));
      assert.equal(new URL(a.source_url).protocol,'https:');
      assert.ok(dictionary.rules.allowed_roles.includes(a.role));
    }
  }
  const merged=mergeTrainingArchive({problems:PROBLEMS,contests:CONTESTS,source:'Local sample'},archive,reviews);
  const g=merged.problems.find(p=>p.id==='cf:2149:G');
  assert.ok(g.skills.has('skill:misra_gries'));
  assert.ok(g.skills.has('group:fundamentals'));
  assert.ok(merged.problems.filter(p=>p.archive).some(p=>p.rating===null));
  assert.ok(merged.contests.some(c=>c.slots?.some(s=>!s.problemId.startsWith('cf:'+c.id+':'))));
  for(const p of merged.problems.filter(p=>p.archive)){
    assert.ok(p.assignments.every(a=>a.method==='solution_review'));
  }
});
