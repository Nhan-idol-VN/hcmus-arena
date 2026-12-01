import {readFile,writeFile} from 'node:fs/promises';

const read=async url=>JSON.parse(await readFile(url,'utf8'));
const [dictionary,problems,archive]=await Promise.all([
  read(new URL('../../dictionary.json',import.meta.url)),
  read(new URL('../data/reviews-2025.json',import.meta.url)),
  read(new URL('../public/catalog-2025.json',import.meta.url))
]);
const definitions=new Map(dictionary.tags.filter(t=>t.selectable).map(t=>[t.id,t]));
const used=new Set();
const coverage={reviewed:0,needs_review:0,code_candidates_only:0,without_reference:0};
if(Object.keys(problems).length!==archive.problems.length)throw Error('Review coverage differs from catalog');
for(const p of archive.problems){
  const row=problems[p.id];
  if(!row)throw Error('Missing review record '+p.id);
  const approved=row.assignments.some(a=>a.method==='solution_review');
  row.status=approved?'reviewed':'needs_review';
  coverage[row.status]++;
  if(!row.sources.length)coverage.without_reference++;
  if(!approved&&row.assignments.length)coverage.code_candidates_only++;
  const seen=new Set();
  for(const a of row.assignments){
    if(!definitions.has(a.tag_id)||seen.has(a.tag_id))throw Error('Invalid assignment '+p.id);
    seen.add(a.tag_id);used.add(a.tag_id);
    if(!dictionary.rules.allowed_roles.includes(a.role)||!a.reason?.trim()||
      !row.sources.includes(a.source_url)||new URL(a.source_url).protocol!=='https:')throw Error('Missing evidence '+p.id);
  }
}
const tags=Object.fromEntries([...used].sort().map(id=>{
  const tag=definitions.get(id);
  return [id,{name:tag.name,group_ids:tag.group_ids}];
}));
const result={dictionary_version:dictionary.version,groups:dictionary.groups,tags,coverage,problems};
await writeFile(new URL('../public/training-tags-2025.json',import.meta.url),JSON.stringify(result,null,1)+'\n');
console.log(coverage);
