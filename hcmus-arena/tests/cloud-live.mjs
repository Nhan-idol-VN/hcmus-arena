import assert from 'node:assert/strict';
import {chromium} from 'playwright-core';

const url=process.env.ARENA_TEST_URL;
if(!url)throw Error('Set ARENA_TEST_URL.');
const browser=await chromium.launch({channel:'chromium'});
try{
 for(let i=1;i<=3;i++){
  const context=await browser.newContext({viewport:{width:i===3?390:1440,height:900},reducedMotion:'reduce'});
  const page=await context.newPage();
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto(url);
  await page.getByLabel('Username',{exact:true}).fill(process.env['uername_'+i]||process.env['username_'+i]);
  await page.getByLabel('Password',{exact:true}).fill(process.env['pass_'+i]);
  await page.getByRole('button',{name:'Sign in',exact:true}).click();
  await page.getByRole('button',{name:'Pick random problem',exact:true}).waitFor();
  if(i===1){
   const status=await page.evaluate(async()=>{
    const key=Object.keys(localStorage).find(k=>k.startsWith('arena.auth.')&&!k.endsWith('.persistent-v1'));
    const session=JSON.parse(localStorage.getItem(key));
    const response=await fetch('/api/check-ac',{method:'POST',headers:{Authorization:'Bearer '+session.access}});
    return {http:response.status,body:await response.json()};
   });
   assert.equal(status.http,200);
   assert.ok(['idle','handle_required','cooldown','pending','accepted','synced'].includes(status.body.status));
  }
  assert.equal(await page.locator('.sidebar').count(),0);
  assert.equal(await page.locator('[data-filter="random:topic"]').count(),0);
  await page.getByRole('button',{name:'Constraints',exact:true}).click();
  await page.locator('[data-filter="random:topic"]').waitFor();
  assert.equal(await page.locator('#viewer').count(),0);
  assert.equal(await page.getByRole('button',{name:'Simulate AC'}).count(),0);
  await page.getByRole('link',{name:'Problemset',exact:true}).click();
  await page.waitForFunction(()=>Number(document.querySelector('#problem-count')?.textContent.match(/^\d+/)?.[0])>=862);
  const mark=page.locator('#problem-rows button[aria-label^="Bookmark"]').first();
  const label=await mark.getAttribute('aria-label');
  const wasMarked=await mark.getAttribute('aria-pressed')==='true';
  await mark.click();
  await page.waitForFunction(({label,pressed})=>document.querySelector('[aria-label="'+label+'"]')?.getAttribute('aria-pressed')===pressed,{label,pressed:String(!wasMarked)});
  await page.reload();
  await page.waitForFunction(({label,pressed})=>document.querySelector('[aria-label="'+label+'"]')?.getAttribute('aria-pressed')===pressed,{label,pressed:String(!wasMarked)});
  await page.getByRole('button',{name:label,exact:true}).click();
  await page.waitForFunction(({label,pressed})=>document.querySelector('[aria-label="'+label+'"]')?.getAttribute('aria-pressed')===pressed,{label,pressed:String(wasMarked)});
  await page.locator('[data-filter="filter:tagMode"]').selectOption('training');
  await page.locator('[data-filter="filter:topic"]').selectOption('skill:misra_gries');
  assert.match(await page.locator('#problem-rows').innerText(),/2149G/);
  await page.getByRole('link',{name:'Random Problem',exact:true}).click();
  await page.locator('.random-stage').waitFor();
  if(i===1)await page.screenshot({path:process.env.TEMP+'/arena-random-live.png',fullPage:true});
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  await page.getByRole('button',{name:'Sign out',exact:true}).click();
  await page.getByRole('heading',{name:'Team sign-in',exact:true}).waitFor();
  assert.deepEqual(errors,[]);
  await context.close();
  console.log('Hosted account',i,'login, catalog, bookmark persistence, logout and responsive layout passed.');
 }
}finally{await browser.close();}
