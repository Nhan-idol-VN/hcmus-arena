import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { configModule } from './config.mjs';

const assets = ['catalog-2025.json','training-tags-2025.json','archive-2017-2019.json','index.html','styles.css','favicon.svg','main.js','app.js','auth.js','catalog.js','config.js','data.js','live-data.js','workspace.js'];
export async function build(output = new URL('../dist/',import.meta.url), env = process.env) {
  const config = configModule(env);
  await mkdir(output,{recursive:true});
  for(const file of await readdir(output)) {
    if(!assets.includes(file)) throw Error('Unexpected file in build output: '+file);
  }
  for(const name of assets){
    const data = name==='config.js' ? config : await readFile(new URL('../public/'+name,import.meta.url));
    const content=name.endsWith('.json')?JSON.stringify(JSON.parse(data)):data;
    await writeFile(new URL(name,output),content);
  }
}
if(import.meta.url===pathToFileURL(process.argv[1]).href){
  await build();
  console.log('Built static assets in dist/.');
}
