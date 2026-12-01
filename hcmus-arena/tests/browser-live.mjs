import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { CONTESTS, PROBLEMS } from './fixtures/data.js';

// Hosted Auth and PostgREST are stubbed at their network boundary. The DB suite executes the actual SQL.
const origin = 'https://arena-test.supabase.co';
const ids = [2,3,4].map(n=>'00000000-0000-4000-8000-00000000000'+n);
const members = ids.map((id,i)=>({id,member_order:i+1,team_id:'team',tracking_started_at:'2026-01-01T00:00:00Z'}));
const snapshot = {members,events:[],solves:[],notifications:[],bookmarks:[],sessions:[]};
const config = {mode:'live',supabaseUrl:origin,supabasePublishableKey:'sb_publishable_test'};
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,channel:'chromium'});
try {
  const page = await browser.newPage({reducedMotion:'reduce'});
  const errors=[];
  let outsider=true,training=null,accepted=[],allowAutomaticAC=false,cancelFailsOnce=true,heldCheck=null;
  const libraryGate=Promise.withResolvers(),historyGate=Promise.withResolvers(),teamGate=Promise.withResolvers();
  let failFirstHistory=true;
  page.on('pageerror',err=>errors.push(err.message));
  if(process.env.ARENA_TEST_RUNTIME_CONFIG!=='1') {
    await page.route('**/config.js',r=>r.fulfill({contentType:'text/javascript',body:'export const CONFIG='+JSON.stringify(config)}));
  }
  await page.route(origin+'/**',async route=>{
    const req=route.request(),path=new URL(req.url()).pathname;
    let json,status=200;
    if(path.endsWith('/catalog_problems'))await libraryGate.promise;
    if(path.endsWith('/workspace_snapshot'))await teamGate.promise;
    if(path==='/auth/v1/otp') {assert.equal(req.postDataJSON().create_user,false);json={};}
    else if(path==='/auth/v1/token') json={access_token:'jwt',refresh_token:'refresh',expires_in:3600};
    else if(path==='/auth/v1/logout') json={};
    else if(path.endsWith('/catalog_contests')) json=CONTESTS.map(c=>({...c,duration_minutes:c.duration,source:'cf'}));
    else if(path.endsWith('/catalog_problems')) json=PROBLEMS.map(p=>({...p,contest_id:p.contestId,official_tags:p.officialTags,custom_tags:p.customTags}));
    else {
      assert.equal(req.headers().authorization,'Bearer jwt');
      if(path.endsWith('/accepted_history')){
        await historyGate.promise;
        if(failFirstHistory){failFirstHistory=false;await route.fulfill({status:503,json:{}});return;}
        const args=req.postDataJSON();
        const rows=accepted.filter(r=>!args.before_time||r.submitted_at<args.before_time);
        json={rows:rows.slice(0,args.page_size),has_more:rows.length>args.page_size};
      }
      else if(path.endsWith('/training_status'))json=training;
      else if(path.endsWith('/start_training')){const a=req.postDataJSON();training={id:a.request_id,problem_id:a.problem_key,state:'active',started_at:new Date().toISOString(),finished_at:null};json=training;}
      else if(path.endsWith('/cancel_training')){
        const a=req.postDataJSON();assert.equal(a.attempt_key,training.id);
        if(cancelFailsOnce){cancelFailsOnce=false;status=503;json={message:'Simulated cancellation failure'};}
        else{if(training.state==='active')training={...training,state:'abandoned',finished_at:new Date().toISOString()};json=training;}
      }
      else if(path.endsWith('/open_workspace')){json=ids[0];if(outsider)status=403;}
      else if(path.endsWith('/workspace_snapshot')) json=snapshot;
      else if(path.endsWith('/expire_workspace_sessions')) json=null;
      else if(path.endsWith('/bookmarks')) {snapshot.bookmarks=[req.postDataJSON().problem_id];json=null;}
      else if(path.endsWith('/start_practice')) {
        const {request_id,contest_key}=req.postDataJSON();
        snapshot.sessions=[{id:request_id,member_id:ids[0],contest_id:contest_key,state:'active',started_at:new Date().toISOString(),ends_at:new Date(Date.now()+3600000).toISOString()}];json=request_id;
      }
      else if(path.endsWith('/finish_practice')) {snapshot.sessions[0].state='completed';json=null;}
      else if(path.endsWith('/notifications')) {
        const eventIds=new URL(req.url()).searchParams.get('event_id').slice(4,-1).split(',');
        for(const n of snapshot.notifications)if(eventIds.includes(n.event_id)&&!n.read_at)n.read_at=req.postDataJSON().read_at;
        json=null;
      }
      else throw Error(path);
    }
    await route.fulfill({status,json});
  });
  await page.route('**/api/check-ac',async route=>{
    if(heldCheck)await heldCheck;
    if(training?.state==='active'&&(allowAutomaticAC||route.request().headers()['x-arena-check']==='manual'))training={...training,state:'accepted',finished_at:new Date().toISOString(),submission_id:123};
    await route.fulfill({json:{status:training?.state==='accepted'?'accepted':'synced'}});
  });
  await page.goto(process.env.ARENA_TEST_URL || 'http://127.0.0.1:3000');
  const button=name=>page.getByRole('button',{name,exact:true});
  await page.getByLabel('Username',{exact:true}).fill('member');
  await page.getByLabel('Password',{exact:true}).fill('test-password');
  await button('Sign in').click();
  await page.getByText('This account has no linked team slot.').waitFor();
  assert.equal(await page.locator('.shell').count(),0);
  assert.equal(await page.locator('#viewer').count(),0);
  outsider=false;
  const idleSync=page.waitForResponse(response=>new URL(response.url()).pathname==='/api/check-ac');
  await button('Retry connection').click();
  await page.getByRole('navigation',{name:'Main navigation'}).waitFor();
  await page.getByRole('heading',{name:'Recent AC'}).waitFor();
  assert.equal(await button('Pick random problem').isDisabled(),true);
  await page.getByRole('link',{name:'Problemset',exact:true}).click();
  await page.getByRole('heading',{name:'Problemset',exact:true}).waitFor();
  await page.getByRole('link',{name:'Random Problem',exact:true}).click();
  teamGate.resolve();
  assert.equal((await idleSync).status(),200);
  libraryGate.resolve();
  await page.locator('[data-action="pick"]:enabled').waitFor();
  await page.getByText('Loading Recent AC…',{exact:true}).waitFor();
  historyGate.resolve();
  await page.locator('[data-action="retry:history"]').click();
  await page.getByText('No accepted submissions yet.',{exact:true}).waitFor();
  assert.equal(training,null);
  await page.getByRole('button',{name:'Pick random problem',exact:true}).waitFor();
  assert.equal(await page.locator('.sidebar').count(),0);
  assert.equal(await page.locator('.metal:not(.hero)').count(),0);
  assert.equal(await page.locator('[data-filter="random:topic"]').count(),0);
  await page.getByRole('button',{name:'Constraints',exact:true}).click();
  await page.getByRole('button',{name:'Hide constraints',exact:true,expanded:true}).waitFor();
  await page.getByRole('button',{name:'Hide constraints',exact:true}).click();
  assert.equal(await page.locator('#random-constraints').isVisible(),false);
  await page.getByRole('button',{name:'Constraints',exact:true,expanded:false}).click();
  await page.locator('[data-filter="random:topic"]').waitFor();
  const mode=page.locator('[data-filter="random:tagMode"]');
  const tag=page.locator('[data-filter="random:topic"]');
  const values=()=>tag.locator('option').evaluateAll(options=>options.slice(1).map(o=>o.value));
  assert.ok((await values()).every(v=>v.startsWith('group:')));
  await mode.selectOption('training');
  assert.ok((await values()).every(v=>v.startsWith('skill:')));
  await tag.selectOption('skill:misra_gries');
  await mode.selectOption('cf');
  assert.equal(await tag.inputValue(),'All topics');
  assert.ok((await values()).every(v=>!v.startsWith('skill:')&&!v.startsWith('group:')));
  await tag.selectOption('dp');
  await mode.selectOption('topic');
  assert.equal(await tag.inputValue(),'All topics');

  const drawStarted=performance.now();
  await page.getByRole('button',{name:'Pick random problem',exact:true}).click();
  await page.getByRole('button',{name:'Check AC',exact:true}).waitFor();
  assert.ok(performance.now()-drawStarted>=1400);
  assert.ok(performance.now()-drawStarted<3500);
  const sessionBeforeTags={id:training.id,started_at:training.started_at};
  await page.getByRole('button',{name:'Show tags',exact:true,expanded:false}).click();
  await page.getByRole('button',{name:'Hide tags',exact:true,expanded:true}).waitFor();
  assert.ok(await page.locator('#random-problem-tags .tag').count());
  assert.equal(training.id,sessionBeforeTags.id);
  assert.equal(training.started_at,sessionBeforeTags.started_at);
  await button('Hide tags').click();
  assert.equal(await page.locator('#random-problem-tags').isVisible(),false);
  await button('Show tags').click();
  await page.reload();
  await page.getByRole('button',{name:'Check AC',exact:true}).waitFor();
  await button('Show tags').waitFor();
  await button('Cancel problem').click();
  await page.getByText('Could not cancel the problem. Please try again.',{exact:true}).waitFor();
  assert.equal(training.state,'active');
  let releaseCheck;
  heldCheck=new Promise(resolve=>{releaseCheck=resolve;});
  const delayedCheck=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/check-ac');
  await button('Check AC').click();
  await button('Checking…').waitFor();
  await button('Cancel problem').click();
  await page.getByRole('heading',{name:'Ready to solve?',exact:true}).waitFor();
  assert.equal(training.state,'abandoned');
  assert.equal(await page.locator('[data-elapsed]').count(),0);
  releaseCheck();heldCheck=null;await delayedCheck;
  await page.reload();
  await page.getByRole('heading',{name:'Ready to solve?',exact:true}).waitFor();
  assert.equal(await page.locator('[data-elapsed]').count(),0);
  await button('Pick random problem').click();
  await button('Check AC').waitFor();
  assert.equal(training.state,'active');
  await button('Show tags').waitFor();
  await page.getByRole('button',{name:'Check AC',exact:true}).click();
  await page.getByRole('heading',{name:'Accepted. Well done!',exact:true}).waitFor();
  assert.ok((await page.locator('.random-stage .result').boundingBox()).height<430);
  const frozen=await page.locator('[data-elapsed]').innerText();
  await page.waitForTimeout(1200);
  assert.equal(await page.locator('[data-elapsed]').innerText(),frozen);
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.getByRole('button',{name:'Pick random problem',exact:true}).click();
  await page.getByRole('button',{name:'Check AC',exact:true}).waitFor();
  allowAutomaticAC=true;
  await page.clock.install();
  await page.clock.fastForward(31000);
  await page.getByRole('heading',{name:'Accepted. Well done!',exact:true}).waitFor();
  assert.equal(await page.locator('.ac-burst').count(),1);
  await page.clock.resume();


  await page.getByRole('link',{name:'Dashboard',exact:true}).click();
  await page.getByRole('heading',{name:'Team Dashboard'}).waitFor();
  assert.equal(await page.locator('[data-counter=total]').getAttribute('data-value'),'0');
  assert.equal(await button('Simulate AC').count(),0);
  assert.equal(await page.locator('#viewer').count(),0);
  await page.getByRole('link',{name:'Problemset',exact:true}).click();
  await button('Bookmark 4A').click();
  await page.locator('[aria-label="Bookmark 4A"][aria-pressed=true]').waitFor();
  await page.reload();
  await page.locator('[aria-label="Bookmark 4A"][aria-pressed=true]').waitFor();
  await page.getByRole('link',{name:'Virtual Contest',exact:true}).click();
  await page.getByLabel('Search contests').fill('1201');
  await button('Start virtual').click();
  await button('End session').click();
  await page.waitForFunction(()=>!document.querySelector('[data-timer]'));
  snapshot.events=[{id:'a',actor_member_id:ids[1],kind:'accepted',problem_id:'cf:4:A',occurred_at:new Date().toISOString()}];
  snapshot.notifications=[{event_id:'a',read_at:null}];
  await button('Refresh workspace').click();
  await page.getByText('Hiếu solved a problem',{exact:true}).first().waitFor();
  await button('Notifications (0 unread)').waitFor();
  assert.equal(await page.locator('#toasts .toast.ac').count(),1);
  await button('Notifications (0 unread)').click();
  await button('Notifications (0 unread)').waitFor();
  assert.equal(await button('Mark all as read').count(),0);
  assert.equal(await button('Mark read').count(),0);
  await page.getByRole('region',{name:'Notifications',exact:true}).getByText('Watermelon',{exact:false}).waitFor();
  await button('Close notifications').click();
  await page.reload();
  await button('Notifications (0 unread)').waitFor();

  snapshot.events.push({id:'own-ac',actor_member_id:ids[0],kind:'accepted',problem_id:'cf:4:A',occurred_at:new Date().toISOString()},
    {id:'contest-only',actor_member_id:ids[2],kind:'contest_started',contest_id:'cf:1201',occurred_at:new Date().toISOString()});
  accepted=snapshot.events.filter(e=>e.kind==='accepted').map((e,i)=>({member_id:e.actor_member_id,member_order:ids.indexOf(e.actor_member_id)+1,
    problem_id:e.problem_id,cf_submission_id:100+i,submitted_at:e.occurred_at,rating:800,duration_seconds:i===1?48:null}));
  accepted.push({...accepted[1],cf_submission_id:999});
  snapshot.notifications.push({event_id:'own-ac',read_at:null});
  await button('Refresh workspace').click();
  await page.getByText('Nhân solved a problem',{exact:true}).first().waitFor();
  await button('Notifications (0 unread)').waitFor();
  await button('Notifications (0 unread)').click();
  await page.getByRole('region',{name:'Notifications',exact:true}).getByText('Nhân solved a problem',{exact:true}).waitFor();
  await button('Notifications (0 unread)').waitFor();
  await button('Close notifications').click();
  await page.getByRole('link',{name:'Random Problem',exact:true}).click();
  const recent=page.getByRole('region',{name:'Recent AC',exact:true});
  await recent.waitFor();
  assert.equal(await recent.locator('.recent-ac-row').count(),3);
  const cardColors=await recent.locator('.recent-ac-row').evaluateAll(rows=>rows.map(el=>getComputedStyle(el).backgroundColor));
  assert.ok(cardColors.every(c=>c==='rgb(28, 30, 34)'));
  await button('Switch theme').click();
  assert.ok((await recent.locator('.recent-ac-row').evaluateAll(rows=>rows.map(el=>getComputedStyle(el).backgroundColor))).every(c=>c==='rgb(255, 255, 255)'));
  await button('Switch theme').click();
  const nameColors=await recent.locator('.ac-author b').evaluateAll(rows=>rows.map(el=>getComputedStyle(el).color));
  assert.notEqual(nameColors[0],nameColors[1]);
  assert.deepEqual(await recent.locator('.ac-author .avatar').allTextContents(),['H','N','N']);
  assert.match(await recent.innerText(),/Watermelon/);
  assert.match(await recent.innerText(),/00:00:48/);
  assert.equal(await recent.locator('[data-ac-difficulty]').count(),3);
  assert.equal(await recent.locator('[data-ac-duration]').count(),3);
  assert.ok(await recent.locator('.ac-problem').first().evaluate(el=>parseFloat(getComputedStyle(el).fontSize)>=19));
  assert.ok(await recent.locator('[data-ac-duration]').first().evaluate(el=>parseFloat(getComputedStyle(el).fontSize)>=22));

  assert.ok(await recent.locator('[title="No timed session recorded for this submission"]').count());
  assert.equal(await recent.locator('time[datetime]').count(),3);
  assert.equal(await recent.locator('a[href="https://codeforces.com/problemset/problem/4/A"]').count(),3);
  accepted=Array.from({length:65},(_,i)=>({...accepted[0],member_order:1+i%2,cf_submission_id:500-i,submitted_at:new Date(Date.now()-i*1000).toISOString()}));
  await button('View all').click();
  await page.getByRole('heading',{name:'All AC submissions',exact:true}).waitFor();
  await page.waitForFunction(()=>document.querySelectorAll('.recent-ac-row').length===50);
  await button('Next').click();
  await page.waitForFunction(()=>document.querySelectorAll('.recent-ac-row').length===15);
  await button('Previous').click();
  await page.waitForFunction(()=>document.querySelectorAll('.recent-ac-row').length===50);
  await button('Back to recent').click();
  await page.waitForFunction(()=>document.querySelectorAll('.recent-ac-row').length===10);
  await page.setViewportSize({width:390,height:844});
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  await page.setViewportSize({width:1280,height:900});

  // All unread events are queued, with one foreground-only seven-second pop-up at a time.
  snapshot.events=Array.from({length:7},(_,i)=>({id:'offline-'+i,actor_member_id:ids[1],kind:'accepted',problem_id:'cf:4:A',occurred_at:new Date(Date.now()-i*1000).toISOString()}));
  snapshot.notifications=snapshot.events.map(e=>({event_id:e.id,read_at:null}));
  await page.reload();
  await button('Notifications (6 unread)').waitFor();
  assert.equal(await page.locator('[data-notification-id="offline-6"]').count(),1);
  assert.equal(snapshot.notifications.filter(n=>n.read_at).length,1);
  await page.clock.pauseAt(await page.evaluate(()=>Date.now()+1000));
  await page.evaluate(()=>{
    window.testHidden=false;
    Object.defineProperty(document,'hidden',{configurable:true,get:()=>window.testHidden});
    window.setTestHidden=value=>{window.testHidden=value;document.dispatchEvent(new Event('visibilitychange'));};
    window.setTestHidden(true);
  });
  const hiddenProgress=await page.locator('[data-notification-id="offline-6"] .progress').getAttribute('style');
  // An hour in a different tab must not consume the active display or mark waiting events read.
  await page.clock.fastForward(3600000);
  assert.equal(await page.locator('[data-notification-id="offline-6"] .progress').getAttribute('style'),hiddenProgress);
  snapshot.events.push({id:'while-away',actor_member_id:ids[2],kind:'accepted',problem_id:'cf:4:A',occurred_at:new Date().toISOString()});
  snapshot.notifications.push({event_id:'while-away',read_at:null});
  await button('Refresh workspace').click();
  assert.equal(snapshot.notifications.at(-1).read_at,null);
  await page.evaluate(()=>window.setTestHidden(false));
  await page.clock.runFor(300);
  assert.equal(await page.locator('[data-notification-id="offline-6"]').count(),1);
  // Complete all eight individual notifications. None are dropped by a summary or a refresh.
  for(const eventId of ['offline-6','offline-5','offline-4','offline-3','offline-2','offline-1','offline-0','while-away']){
    await page.locator(`[data-notification-id="${eventId}"]`).waitFor();
    assert.equal(await page.locator('#toasts .toast.ac').count(),1);
    const remaining=await page.locator(`[data-notification-id="${eventId}"] .progress`).evaluate(el=>Number(el.style.transform.slice(7,-1))*7000);
    await page.clock.runFor(Math.ceil(remaining)+200);
  }
  await button('Notifications (0 unread)').waitFor();
  assert.ok(snapshot.notifications.every(n=>n.read_at));
  assert.equal(await page.locator('#toasts .toast.ac').count(),0);
  // Exact return-to-tab case: no pop-up was active when a teammate accepted the problem.
  await page.evaluate(()=>window.setTestHidden(true));
  snapshot.events.push({id:'tab-return',actor_member_id:ids[2],kind:'accepted',problem_id:'cf:4:A',occurred_at:new Date().toISOString()});
  snapshot.notifications.push({event_id:'tab-return',read_at:null});
  await button('Refresh workspace').click();
  await page.clock.fastForward(3600000);
  assert.equal(snapshot.notifications.at(-1).read_at,null);
  assert.equal(await page.locator('#toasts .toast.ac').count(),0);
  await page.evaluate(()=>window.setTestHidden(false));
  await page.clock.runFor(300);
  await page.locator('[data-notification-id="tab-return"]').waitFor();
  await page.clock.runFor(6000);
  assert.equal(await page.locator('[data-notification-id="tab-return"]').count(),1);
  await page.clock.runFor(1500);
  assert.equal(await page.locator('[data-notification-id="tab-return"]').count(),0);
  // A partially displayed event survives reload even though its read flag is already saved.
  snapshot.events.push({id:'reload-active',actor_member_id:ids[0],kind:'accepted',problem_id:'cf:4:A',occurred_at:new Date().toISOString()});
  snapshot.notifications.push({event_id:'reload-active',read_at:null});
  await button('Refresh workspace').click();
  await page.clock.runFor(300);
  await page.locator('[data-notification-id="reload-active"]').waitFor();
  await page.clock.runFor(300);
  await button('Notifications (0 unread)').waitFor();
  await page.reload();
  await page.locator('[data-notification-id="reload-active"]').waitFor();
  await page.clock.runFor(300);
  await button('Notifications (0 unread)').waitFor();
  await page.clock.runFor(7500);
  await page.clock.resume();
  await page.getByRole('link',{name:'Settings',exact:true}).click();
  await page.locator('#toast-setting').uncheck();
  snapshot.events.push({id:'not-displayed',actor_member_id:ids[1],kind:'accepted',problem_id:'cf:4:A',occurred_at:new Date().toISOString()});
  snapshot.notifications.push({event_id:'not-displayed',read_at:null});
  await button('Refresh workspace').click();
  await button('Notifications (1 unread)').waitFor();
  assert.equal(snapshot.notifications.at(-1).read_at,null);
  await button('Notifications (1 unread)').click();
  await button('Notifications (0 unread)').waitFor();
  await button('Close notifications').click();
  await page.locator('#toast-setting').check();

  for(const name of ['Random Problem','Analytics','Leaderboard','Settings']){
    await page.getByRole('link',{name,exact:true}).click();
    if(name==='Random Problem')await page.getByRole('button',{name:'Pick random problem',exact:true}).waitFor();
    else await page.getByRole('heading',{name,exact:true}).first().waitFor();
  }
  assert.equal(await button('Reset demo data').count(),0);
  assert.equal(await page.evaluate(()=>localStorage.getItem('hcmus-arena-demo-v1')),null);
  await button('Sign out').click();
  await page.getByRole('heading',{name:'Team sign-in'}).waitFor();
  assert.deepEqual(errors,[]);
  console.log('HTTP live UI passed with simulated Supabase responses.');
}finally{await browser.close();}
