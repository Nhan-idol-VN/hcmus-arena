import {readFile, writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';

// Dollar-quote the JSON as data, including apostrophes and backslashes in titles.
function jsonRows(rows) {
  const data=JSON.stringify(rows);
  let delimiter='$catalog$';
  while(data.includes(delimiter)) delimiter=delimiter.replace('$catalog','$catalog_');
  return delimiter+data+delimiter+'::jsonb';
}

export async function archiveSQL(year=2025) {
  if(![2013,2014,2017,2018,2019,2020,2021,2022,2023,2024,2025].includes(year))throw Error('Unsupported archive year');
  const read=async name=>JSON.parse(await readFile(new URL('../public/'+name,import.meta.url),'utf8'));
  let archive,review;
  if(year===2025){
    [archive,review]=await Promise.all([read('catalog-2025.json'),read('training-tags-2025.json')]);
  }else{
    const data=JSON.parse(await readFile(new URL('../data/codeforces-'+year+'.json',import.meta.url),'utf8'));
    const bundle=await read('archive-2017-2019.json');
    archive=data.catalog;
    review={problems:data.reviews,tags:Object.fromEntries([...new Set(Object.values(data.reviews).flatMap(r=>r.assignments.map(a=>a.tag_id)))].map(id=>[id,bundle.reviews.tags[id]]))};
  }
  const rows=Object.entries(review.problems).flatMap(([problem_id,p])=>p.assignments
    .filter(a=>a.method==='solution_review').map(a=>({problem_id,slug:a.tag_id,evidence:a})));
  const tags=Object.entries(review.tags).map(([slug,t])=>({slug,label:t.name}));
  const sources=Object.entries(review.problems).flatMap(([problem_id,p])=>p.sources.map(source_url=>({problem_id,source_url})));
  const slots=new Map(archive.contests.map(c=>[c.id,[]]));
  for(const s of archive.contest_problems)slots.get(s.contest_id).push({problem_index:s.problem_index,problem_id:s.problem_id});
  const contests=archive.contests.map(c=>({...c,source_payload:{contest_problems:slots.get(c.id)}}));
  return `begin;
select pg_advisory_xact_lock(${year},837);
insert into public.contests(id,source,cf_contest_id,name,kind,start_time,contest_year,duration_seconds,phase,is_demo,source_payload)
select id,source,cf_contest_id,name,kind,start_time,contest_year,duration_seconds,phase,false,source_payload
from jsonb_populate_recordset(null::public.contests,${jsonRows(contests)})
on conflict (id) do update set name=excluded.name,kind=excluded.kind,start_time=excluded.start_time,
  duration_seconds=excluded.duration_seconds,phase=excluded.phase,
  source_payload=coalesce(contests.source_payload,'{}'::jsonb)||excluded.source_payload where not contests.is_demo;

insert into public.problems(id,contest_id,problem_index,name,rating,official_tags,solved_count,is_demo)
select id,contest_id,problem_index,name,rating,official_tags,solved_count,false
from jsonb_populate_recordset(null::public.problems,${jsonRows(archive.problems)})
on conflict (id) do update set name=excluded.name,rating=excluded.rating,official_tags=excluded.official_tags,
  solved_count=excluded.solved_count where not problems.is_demo;

insert into public.tags(slug,label)
select slug,label from jsonb_to_recordset(${jsonRows(tags)}) as x(slug text,label text)
on conflict (slug) do nothing;

insert into public.editorial_sources(problem_id,source_url)
select problem_id,source_url from jsonb_to_recordset(${jsonRows(sources)}) as x(problem_id text,source_url text)
on conflict (problem_id,source_url) do nothing;

-- Reconcile only assignments managed by this archive; team reviews use other versions.
delete from public.problem_tags where source='manual' and classifier_version='cf-${year}-archive'
  and problem_id in (select id from jsonb_populate_recordset(null::public.problems,${jsonRows(archive.problems)}));
insert into public.problem_tags(problem_id,tag_id,source,classifier_version,review_status,evidence)
select x.problem_id,t.id,'manual','cf-${year}-archive','approved',x.evidence
from jsonb_to_recordset(${jsonRows(rows)}) as x(problem_id text,slug text,evidence jsonb)
join public.tags t on t.slug=x.slug;
commit;
`;
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const [file]=process.argv.slice(2);
  if(!file)throw Error('Supply a destination path for the SQL file.');
  await writeFile(file,await archiveSQL(),{encoding:'utf8',flag:'wx'});
}
