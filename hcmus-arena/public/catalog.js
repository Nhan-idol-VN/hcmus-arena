import {CONFIG} from './config.js';
import {PROBLEMS,CONTESTS} from './data.js';
export async function loadCatalog(config=CONFIG, fetchCatalog=fetch){
 const local={problems:PROBLEMS,contests:CONTESTS,source:'Local sample'};
 const base=config.supabaseUrl.trim().replace(/\/$/,''); const key=config.supabasePublishableKey.trim();
 if(!base||!key)return local;
 if(!/^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(base)||!key.startsWith('sb_publishable_'))return {...local,source:'Local sample (invalid catalog config)'};
 try{
  const request=async(table,query)=>{const r=await fetchCatalog(`${base}/rest/v1/${table}?${query}`,{headers:{apikey:key},signal:AbortSignal.timeout(8000)});if(!r.ok)throw Error('catalog '+r.status);return r.json();};
  const real=config.mode==='live';
  const pages=async(table,order)=>{
    const rows=[];
    const limit=500;
    for(let offset=0;;offset+=limit){
      const page=await request(table,`select=*&order=${order}&limit=${limit}&offset=${offset}`);
      if(!Array.isArray(page)||page.length>limit)throw Error('Invalid catalog page');
      rows.push(...page);
      if(page.length<limit)return rows;
    }
  };
  const [p,c]=await Promise.all([pages(real?'catalog_problems':'demo_catalog_problems','contest_id,index'),pages(real?'catalog_contests':'demo_catalog_contests','id')]);
  const textList = items => Array.isArray(items) && items.every(s=>typeof s==='string');
  if (!Array.isArray(c) || !c.length || !c.every(x=>x.source==='cf' && Number.isSafeInteger(x.id) &&
      typeof x.name==='string' && Number.isInteger(x.year) && Number.isInteger(x.duration_minutes) && x.duration_minutes>0)) throw Error('Invalid contests');
  const ids = new Set(c.map(x=>x.id));
  if (!Array.isArray(p) || !p.length || !p.every(x=>ids.has(x.contest_id) && x.source==='cf' &&
      /^[A-Za-z0-9]+$/.test(x.index) && x.id==='cf:'+x.contest_id+':'+x.index &&
      typeof x.name==='string' && Number.isInteger(x.year) && (x.rating===null || Number.isInteger(x.rating)) &&
      textList(x.official_tags) && textList(x.custom_tags))) throw Error('Invalid problems');
  const problems=p.map(x=>({id:x.id,contestId:x.contest_id,index:x.index,name:x.name,rating:x.rating,year:x.year,officialTags:x.official_tags,customTags:x.custom_tags,source:x.source}));
  const contests=c.map(x=>({id:x.id,name:x.name,kind:x.kind,year:x.year,duration:x.duration_minutes,source:x.source}));
  // Keep seed references available for consistent local demo history.
  if(!real&&(PROBLEMS.some(x=>!problems.some(y=>y.id===x.id))||CONTESTS.some(x=>!contests.some(y=>y.id===x.id))))throw Error('incomplete seed');
  return {problems,contests,source:real?'Supabase catalog':'Supabase sample catalog'};
 }catch(e){return {...local,source:'Local sample (Supabase unavailable)'};}
}

export function mergeTrainingArchive(base, archive, reviews) {
  const problems = new Map(base.problems.map(p => [p.id,p]));
  const contests = new Map(base.contests.map(c => [c.id,c]));
  const topicOptions = new Map(base.topicOptions);
  const groupNames = new Map(reviews.groups.map(g => [g.id,g.name_vi]));
  for (const c of archive.contests) {
    contests.set(c.cf_contest_id, {id:c.cf_contest_id, name:c.name, kind:c.kind, year:c.contest_year,
      duration:c.duration_seconds/60, source:c.source, archive:true, slots:[]});
  }
  for (const p of archive.problems) {
    const record = reviews.problems[p.id];
    const assignments = record.assignments.filter(t => t.method === 'solution_review');
    const skills = new Set();
    const customTags = [];
    for (const a of assignments) {
      const tag = reviews.tags[a.tag_id];
      const key = 'skill:'+a.tag_id;
      skills.add(key);
      topicOptions.set(key,'Training · '+tag.name);
      customTags.push(tag.name);
      for (const g of tag.group_ids) {
        skills.add('group:'+g);
        topicOptions.set('group:'+g,'Topic · '+groupNames.get(g));
      }
    }
    const cid = Number(p.contest_id.slice(3));
    problems.set(p.id,{id:p.id,contestId:cid,index:p.problem_index,name:p.name,rating:p.rating,
      year:contests.get(cid).year,source:'cf',archive:true,officialTags:p.official_tags,customTags,skills,assignments});
  }
  for (const slot of archive.contest_problems) {
    const c = contests.get(Number(slot.contest_id.slice(3)));
    c.slots.push({problemId:slot.problem_id,index:slot.problem_index});
  }
  return {problems:[...problems.values()], contests:[...contests.values()], topicOptions,
    source:base.source+' + Codeforces '+[...new Set(archive.contests.map(c=>c.contest_year))].sort().join(', '),
    tagNames:{...base.tagNames,...reviews.tags}};
}

export async function loadTrainingArchive(base, request=fetch) {
  const read = async name => {
    const response = await request(new URL(name,import.meta.url));
    if (!response.ok) throw Error('Archive request failed');
    return response.json();
  };
  const [current,historical]=await Promise.allSettled([
    Promise.all([read('catalog-2025.json'),read('training-tags-2025.json')]),
    read('archive-2017-2019.json')
  ]);
  try {
    if(current.status==='rejected')throw current.reason;
    const [archive,reviews] = current.value;
    base=mergeTrainingArchive(base,archive,reviews);
  } catch {
    base={...base,source:base.source+' (2025 archive unavailable)'};
  }
  try {
    if(historical.status==='rejected')throw historical.reason;
    const {catalog,reviews}=historical.value;
    return mergeTrainingArchive(base,catalog,reviews);
  } catch {
    return {...base,source:base.source+' (historical archive unavailable)'};
  }
}

// Archives already supply the metadata and reviewed tags for published problems.
// Check public IDs on each visit so database-only imports are still included.
export async function loadLiveCatalog(config=CONFIG, request=fetch) {
  async function ids(table) {
    const limit=1000;
    async function read(offset){
      const url=new URL('/rest/v1/'+table,config.supabaseUrl);
      url.search=new URLSearchParams({select:'id',order:'id',limit,offset});
      const headers={apikey:config.supabasePublishableKey};
      if(offset===0)headers.Prefer='count=exact';
      const response=await request(url,{headers,signal:AbortSignal.timeout(8000)});
      if(!response.ok)throw Error('Catalog inventory unavailable');
      const page=await response.json();
      if(!Array.isArray(page)||page.length>limit)throw Error('Invalid catalog inventory');
      const range=response.headers.get('Content-Range');
      const count=range?.match(/\/(\d+)$/);
      return {ids:page.map(row=>row.id),total:count?Number(count[1]):null};
    }
    let page=await read(0);
    const result=page.ids;
    if(!result.length)return result;
    if(page.total!==null){
      const pending=[];
      for(let offset=result.length;offset<page.total;offset+=result.length)pending.push(read(offset));
      for(const rest of await Promise.all(pending))result.push(...rest.ids);
    }else{
      while(page.ids.length===limit){
        page=await read(result.length);
        result.push(...page.ids);
      }
    }
    return result;
  }
  const [archive,problems,contests]=await Promise.all([
    loadTrainingArchive({problems:[],contests:[],source:'Supabase catalog'},request),
    ids('catalog_problems'),ids('catalog_contests')
  ]);
  if(!problems.length||!contests.length)throw Error('Empty live catalog');
  const problemIds=new Set(archive.problems.map(p=>p.id));
  const contestIds=new Set(archive.contests.map(c=>c.id));
  if(problems.every(id=>problemIds.has(id))&&contests.every(id=>contestIds.has(id)))return archive;
  const database=await loadCatalog(config,request);
  if(database.source!=='Supabase catalog')throw Error('Catalog unavailable');
  return {...archive,
    problems:[...database.problems.filter(p=>!problemIds.has(p.id)),...archive.problems],
    contests:[...database.contests.filter(c=>!contestIds.has(c.id)),...archive.contests]};
}
