import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

const url=process.env.ARENA_TEST_URL;
if(!url) throw Error('Set ARENA_TEST_URL to the preview URL.');
const browser=await chromium.launch({channel:'chromium',executablePath:process.env.CHROMIUM_PATH||undefined});
try {
  const page=await browser.newPage();
  await page.goto(url);
  const {mode,supabaseUrl,supabasePublishableKey}=await page.evaluate(async()=> (await import('./config.js')).CONFIG);
  if(mode==='live'){
    await page.getByRole('heading',{name:'Team sign-in'}).waitFor();
    for(const table of ['catalog_contests','catalog_problems']){
      const rows=await page.evaluate(async({base,key,table})=>{
        const res=await fetch(base+'/rest/v1/'+table+'?select=id&limit=1',{headers:{apikey:key}});
        if(!res.ok)throw Error('Public view returned '+res.status);
        return res.json();
      },{base:supabaseUrl,key:supabasePublishableKey,table});
      assert.equal(rows.length,1);
    }
  } else {
    await page.getByRole('heading',{name:'Team Dashboard'}).waitFor();
    await page.getByRole('link',{name:'Random Problem',exact:true}).click();
    await page.getByRole('button',{name:'Pick random problem'}).click();
    assert.ok((await page.getByRole('link',{name:'Open in Codeforces'}).getAttribute('href')).startsWith('https://codeforces.com/'));
  }
  console.log('Read-only preview smoke passed:',mode);
} finally {await browser.close();}
