import {TEAM,TZ,MEMBERS,PROBLEMS,CONTESTS,newState,metrics,rank,problemUrl,contestUrl,dateKey,daysBefore,code} from './data.js';
import {client, slot} from './workspace.js';
import {CONFIG} from './config.js';
import {fromSnapshot, setBookmark} from './live-data.js';
import {loadCatalog,loadTrainingArchive,loadLiveCatalog} from './catalog.js';
const root=document.querySelector('#app'), KEY='hcmus-arena-demo-v1';
const icons={logo:'<path d="m8 5-7 7 7 7m8-14 7 7-7 7M14 2l-4 20"/>',dashboard:'<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',book:'<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/>',shuffle:'<path d="m18 3 3 3-3 3m0 6 3 3-3 3M3 6h3c5 0 7 12 12 12h3M3 18h3c2.5 0 4-3 5-5m2-4c1-2 3-3 5-3h3"/>',trophy:'<path d="M8 21h8M12 17v4M7 4h10v7a5 5 0 0 1-10 0zM7 6H3v2a4 4 0 0 0 4 4m10-6h4v2a4 4 0 0 1-4 4"/>',chart:'<path d="M3 3v18h18M7 14l4-5 4 3 6-8"/>',users:'<circle cx="9" cy="7" r="3"/><path d="M3 21v-3a6 6 0 0 1 12 0v3M16 4a3 3 0 0 1 0 6m1 4a5 5 0 0 1 4 5v2"/>',settings:'<circle cx="12" cy="12" r="3"/><path d="m10 3-1 3-3 1-3 3 2 2-1 3 3 3 3-1 2 3 3-1 1-3 4-1 1-4-3-2-1-4z"/>',bell:'<path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/>',check:'<path d="m5 12 4 4L19 6"/>',circle:'<circle cx="12" cy="12" r="8"/>',flag:'<path d="M5 22V3m0 1c6-4 8 4 15 0v11c-7 4-9-4-15 0"/>',swords:'<path d="m3 3 5 1 11 13-3 3L3 8zm13 9 5-5V3h-4l-5 5M3 21l5-5M3 15l6 6m6-6 6 6"/>',refresh:'<path d="M20 7a9 9 0 1 0 1 10M20 3v5h-5"/>',moon:'<path d="M20 15A9 9 0 0 1 9 4a9 9 0 1 0 11 11Z"/>',sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l2 2m10 10 2 2M5 19l2-2m10-10 2-2"/>',x:'<path d="m6 6 12 12M6 18 18 6"/>',bookmark:'<path d="M6 4h12v17l-6-4-6 4z"/>',external:'<path d="M13 4h7v7m0-7-9 9M10 4H4v16h16v-6"/>',login:'<path d="M10 17l5-5-5-5M3 12h12M15 3h5v18h-5"/>',wifi:'<path d="M3 9a15 15 0 0 1 18 0M6 13a10 10 0 0 1 12 0M9 17a5 5 0 0 1 6 0M12 21h.01"/>'};
const icon=(name,size=18)=>`<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name]||icons.circle}</svg>`;
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const sum=a=>a.reduce((x,y)=>x+y,0),fmt=n=>Number(n).toLocaleString('en-US'),compact=n=>n>=1000?(n/1000).toFixed(1).replace(/\.0$/,'')+'k':String(n);
const member=id=>MEMBERS.find(m=>m.id===id),color=m=>`var(--member${m.color})`;
const nav=[['dashboard','Dashboard','dashboard'],['problemset','Problemset','book'],['random','Random Problem','shuffle'],['virtual','Virtual Contest','trophy'],['analytics','Analytics','chart'],['leaderboard','Leaderboard','users'],['settings','Settings','settings']];
let catalog={problems:PROBLEMS,contests:CONTESTS,source:'Local sample'};
const problem=id=>catalog.problems.find(p=>p.id===id),contest=id=>catalog.contests.find(c=>c.id===Number(id));
const defaults=()=>({q:'',min:'',max:'',tagMode:'topic',topic:'All topics',year:'All years',status:'Any status',hide:false});
const randomDefaults=()=>({...defaults(),min:'1400',max:'2300',status:'Unsolved by me',hide:true});
let state, refreshing, busy=false, snapshotKey='';
const live=Boolean(client);
let entered=false,liveUpdatesStarted=false;
const startup={catalog:'pending',team:'pending',history:'pending'};
const partReady=key=>!live||startup[key]==='ready';
const partNames={catalog:'problem library',team:'workspace',history:'Recent AC'};
function loadingPart(key){
 const name=partNames[key];
 return startup[key]==='failed'
   ? `<div role="status">Could not load ${name}. ${btn('Retry','retry:'+key)}</div>`
   : `<div role="status" aria-busy="true">Loading ${name}…</div>`;
}
const prefKey=()=>`arena.preferences.${slot}`;
let entryPrefs;
function savedPreferences(){
 let stored;
 try{stored=JSON.parse(localStorage.getItem(prefKey()));}catch{storageOk=false;}
 return {theme:stored?.theme==='light'?'light':'dark',motion:stored?.motion!==false,toasts:stored?.toasts!==false};
}
if(!live)try{const raw=JSON.parse(localStorage.getItem(KEY));state=raw?.version===1&&member(raw.viewer)&&Array.isArray(raw.solves)&&Array.isArray(raw.events)&&Array.isArray(raw.sessions)&&Array.isArray(raw.history)&&raw.handles&&MEMBERS.every(m=>Array.isArray(raw.reads?.[m.id])&&Array.isArray(raw.bookmarks?.[m.id]))&&Number.isFinite(raw.startedAt)?raw:newState();}catch{state=newState();}
let storageOk=true;
function save(){try{if(live){const {theme,motion,toasts}=state;localStorage.setItem(prefKey(),JSON.stringify({theme,motion,toasts}));}
 else localStorage.setItem(KEY,JSON.stringify(state));}catch{storageOk=false;}}
const ui={page:nav.some(x=>x[0]===location.hash.slice(1))?location.hash.slice(1):'random',period:7,bell:false,feed:'All',actor:'hieu',filter:defaults(),random:randomDefaults(),pick:null,sort:'rating',contestQuery:'',problemLimit:50,constraints:false,randomTags:null};
let toasts=[],pendingToasts=[],toastOwner=null,animateCharts=false;
const scheduledNotifications=new Set();
const reduced=()=>window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const id=()=>globalThis.crypto?.randomUUID?.()||`${Date.now()}-${Math.random().toString(36).slice(2)}`;
const read=e=>state.reads[state.viewer]?.includes(e.id)||false;
const recipient=e=>live ? state.recipients.includes(e.id) : e.member!==state.viewer;
const unread=()=>state.events.filter(e=>recipient(e)&&!read(e)).length;
const cfRating=m=>(live ? state.cfRatings[m.id] : m.cfRating)??'—';
const difficultyFor=e=>live ? state.solves.find(s=>s.member===e.member&&s.problem===e.problem)?.rating??0 : problem(e.problem)?.rating??0;
const marks=()=>state.bookmarks[state.viewer]||[];
const hasSolved=(m,p)=>state.solves.some(s=>s.member===m&&s.problem===p&&s.at>=state.startedAt);
const active=m=>state.sessions.find(s=>s.member===m&&s.end>Date.now());
const btn=(label,act,i='',cls='',disabled=false)=>`<button type="button" class="btn ${cls}" data-action="${esc(act)}" ${disabled?'disabled':''}>${i?icon(i,15):''}${esc(label)}</button>`;
const iconbtn=(label,act,i,extra='')=>`<button class="iconbtn" type="button" title="${esc(label)}" aria-label="${esc(label)}" data-action="${esc(act)}">${icon(i,17)}${extra}</button>`;
const link=(href,label,cls='btn')=>`<a class="${cls}" href="${esc(href)}" target="_blank" rel="noopener noreferrer">${esc(label)} ${icon('external',13)}</a>`;
const avatar=m=>`<div class="avatar" style="--mc:${color(m)}">${m.initial}</div>`;
const heading=(k,t,d,right='')=>`<div class="spread head"><div><div class="eyebrow">${k}</div><h1>${t}</h1><p>${d}</p></div>${right}</div>`;
const opts=(a,v)=>a.map(x=>{const [value,label]=Array.isArray(x)?x:[x,x];return `<option value="${esc(value)}" ${String(v)===String(value)?'selected':''}>${esc(label)}</option>`}).join('');
const tabs=(a,v,k)=>`<div class="tabs">${a.map(x=>`<button data-action="${k}:${x}" class="${String(x)===String(v)?'active':''}">${k==='period'?x+'D':x}</button>`).join('')}</div>`;
const counter=(k,v,short=false)=>`<span data-counter="${k}" data-value="${v}" data-compact="${short?1:0}">${short?compact(v):fmt(v)}</span>`;
const types={ac:{label:'ACCEPTED',verb:'solved a problem',i:'check',c:'var(--green)'},start:{label:'CONTEST STARTED',verb:'started a virtual contest',i:'swords',c:'var(--accent)'},finish:{label:'CONTEST FINISHED',verb:'finished a virtual contest',i:'flag',c:'var(--gold)'}};
function relative(at){let m=Math.max(0,Math.floor((Date.now()-at)/60000));return m===0?'Just now':m<60?`${m} min ago`:m<1440?`${Math.floor(m/60)} hr ago`:`${Math.floor(m/1440)}d ago`;}
function eventDetail(e){let p=problem(e.problem)||e.problemInfo,c=contest(e.contest);return p?`${code(p)} — ${p.name}`:c?c.name:live?(e.problem||`Contest #${e.contest}`):'Unknown sample item';}
function eventLink(e){
 let p=problem(e.problem)||e.problemInfo;
 if(!p&&live&&e.problem){
   const id=/^(cf|gym):(\d+):([a-z0-9]+)$/i.exec(e.problem);
   if(id)p={source:id[1],contestId:id[2],index:id[3]};
 }
 const c=contest(e.contest)||(live&&e.contest?{id:e.contest}:null);
 return p?link(problemUrl(p),'Open problem','event-link'):c?link(contestUrl(c),'Open contest','event-link'):'';
}
function eventRow(e,notification=false){const t=types[e.type],m=member(e.member),p=problem(e.problem)||e.problemInfo;if(!t||!m)return '';const isUnread=recipient(e)&&!read(e);return `<div class="event ${notification&&isUnread?'unread':''}"><div class="etype" style="--ec:${t.c}">${icon(t.i,19)}</div><div class="grow"><div class="event-title"><b style="color:${color(m)}">${m.name}</b> ${t.verb}</div><div class="event-desc">${esc(eventDetail(e))}${p&&e.type==='ac'?` <span class="success">· +${difficultyFor(e)} difficulty</span>`:''}</div><div class="small" style="margin-top:4px">${eventLink(e)}</div></div><div class="center"><div class="event-time">${relative(e.at)} ${notification&&isUnread?'<i class="dot" style="--mc:var(--accent)"></i>':''}</div></div></div>`;}
function feed(){const a=state.events.filter(e=>ui.feed==='All'||ui.feed==='Accepted'&&e.type==='ac'||ui.feed==='Contests'&&e.type!=='ac').slice(0,10);return `<div class="spread section"><div class="row"><h2>Live team activity</h2><span class="small"><i class="dot pulse" style="--mc:${state.online?'var(--green)':'var(--gold)'}"></i>${live?'TEAM WORKSPACE':state.online?'DEMO ONLINE':'DEMO OFFLINE'}</span></div>${tabs(['All','Accepted','Contests'],ui.feed,'feed')}</div><div class="panel">${a.length?a.map(e=>eventRow(e)).join(''):'<div class="empty">No matching events.</div>'}</div>`;}
function notificationPanel(){
 const events=state.events.filter(recipient);
 return `<div class="pop" role="region" aria-label="Notifications"><div class="pophead spread"><h2>Notifications</h2>${iconbtn('Close notifications','bell','x')}</div>
 <div class="poplist">${events.length?events.map(e=>eventRow(e,true)).join(''):'<div class="empty">You’re all caught up.</div>'}</div></div>`;
}
let readingNotifications=null,notificationFrame=null;
const displayedNotifications=new Set();
function rememberVisibleNotifications(){
 if(notificationFrame!==null)return;
 notificationFrame=requestAnimationFrame(()=>{
  notificationFrame=null;
  if(document.hidden||!state)return;
  let changed=false;
  for(const el of root.querySelectorAll('[data-toast]')){
   const toast=toasts.find(t=>t.id===el.dataset.toast),event=toast?.event,box=el.getBoundingClientRect();
   if(toast&&box.width>0&&box.height>0&&box.top<innerHeight&&box.bottom>0)toast.visible=true;
   if(event&&recipient(event)&&!displayedNotifications.has(event.id)&&box.width>0&&box.height>0&&box.top<innerHeight&&box.bottom>0){
    displayedNotifications.add(event.id);changed=true;
   }
  }
  persistNotificationQueue();
  if(changed)void readOpenedNotifications();
 });
}
document.addEventListener('visibilitychange',rememberVisibleNotifications);
window.addEventListener('resize',rememberVisibleNotifications);
async function readOpenedNotifications(){
 if(document.hidden||!state)return;
 if(readingNotifications)return readingNotifications;
 const ids=state.events.filter(e=>recipient(e)&&!read(e)&&(ui.bell||displayedNotifications.has(e.id))).map(e=>e.id);
 if(!ids.length)return;
 if(!live){state.reads[state.viewer]=[...new Set([...state.reads[state.viewer],...ids])];save();render();return;}
 let succeeded=false;
 readingNotifications=(async()=>{
  for(let offset=0;offset<ids.length;offset+=100){
   const eventIds=ids.slice(offset,offset+100).map(encodeURIComponent).join(',');
   await client.rest('notifications?recipient_member_id=eq.'+slot+'&read_at=is.null&event_id=in.('+eventIds+')',{
    method:'PATCH',body:JSON.stringify({read_at:new Date().toISOString()})
   });
  }
  await refreshWorkspace();succeeded=true;
 })().catch(()=>{generic('Could not save read status','Retrying automatically.','var(--gold)');})
 .finally(()=>{readingNotifications=null;if(succeeded&&state.events.some(e=>recipient(e)&&!read(e)&&(ui.bell||displayedNotifications.has(e.id))))void readOpenedNotifications();});
 return readingNotifications;
}
function metric(k,title,v,foot,c,short=false){return `<div class="panel metric" style="--mc:${c}"><div class="small">${title}</div><div class="num">${counter(k,v,short)}</div><div class="small">${foot}</div></div>`;}
function memberCard(m){const s=metrics(state,m.id),a=active(m.id);return `<div class="panel member ${a?'active':''}" style="--mc:${color(m)}"><div class="row">${avatar(m)}<div class="grow"><h3>${m.name}</h3><div class="small">${esc(state.handles[m.id]||'Handle not linked')}</div></div>${a?'<span class="small danger" title="In virtual contest"><i class="dot pulse" style="--mc:var(--accent)"></i>In contest</span>':''}</div><div class="member-stats"><div><div class="small">Virtual rating</div><b class="mono">0</b><div class="small">${rank(0)}</div></div><div><div class="small">CF rating${live?'':' (demo)'}</div><b class="mono" style="color:var(--blue)">${cfRating(m)}</b></div></div><div class="rule"></div><div class="member-stats"><div><div class="small">Solved</div><b class="mono">${counter('s'+m.id,s.solved)}</b></div><div><div class="small">Difficulty sum</div><b class="mono">${counter('d'+m.id,s.difficulty)}</b></div></div></div>`;}
function chart(kind){
 const n=kind==='rating'?7:ui.period;const dates=Array.from({length:n},(_,i)=>dateKey(daysBefore(n-1-i)));
 const data=MEMBERS.map(m=>dates.map(d=>{if(kind==='rating')return 0;const a=state.solves.filter(s=>s.member===m.id&&s.at>=state.startedAt&&dateKey(s.at)===d);return kind==='difficulty'?sum(a.map(s=>s.rating??0)):a.length;}));
 const step=kind==='rating'?100:kind==='difficulty'?Math.max(500,Math.ceil(Math.max(...data.flat())/4/500)*500):Math.max(1,Math.ceil(Math.max(...data.flat())/4));const max=step*4;
 const w=520,h=225,l=43,r=18,t=17,b=30,x=i=>l+i*(w-l-r)/(n-1),y=v=>t+(h-t-b)*(1-v/max);let svg='';
 for(let i=0;i<=4;i++){let v=step*i;svg+=`<line x1="${l}" x2="${w-r}" y1="${y(v)}" y2="${y(v)}" stroke="var(--border)" stroke-dasharray="3 4"/><text x="${l-9}" y="${y(v)+4}" font-size="11" fill="var(--muted)" text-anchor="end">${kind==='difficulty'?compact(v):v}</text>`;}
 const ticks=n===7?[0,1,2,3,4,5,6]:[0,Math.floor((n-1)/3),Math.floor((n-1)*2/3),n-1];
 for(const i of ticks){const d=kind==='rating'?(i===0?'Start':i===n-1?'Now':''):i===n-1?'Today':dates[i].slice(5).replace('-','/');svg+=`<text x="${x(i)}" y="${h-6}" text-anchor="middle" font-size="10" fill="var(--muted)">${d}</text>`;}
 data.forEach((a,j)=>{svg+=`<polyline ${animateCharts&&kind!=='rating'?'class="draw"':''} ${kind==='rating'?`stroke-dasharray="${j===0?'0':j===1?'7 5':'2 5'}"`:''} pathLength="${kind==='rating'?520:1}" points="${a.map((v,i)=>`${x(i)},${y(v)}`).join(' ')}" fill="none" stroke="${color(MEMBERS[j])}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>`;if(n<=14)a.forEach((v,i)=>svg+=`<circle cx="${x(i)}" cy="${y(v)}" r="3" fill="var(--panel)" stroke="${color(MEMBERS[j])}" stroke-width="1.6"><title>${MEMBERS[j].name}: ${fmt(v)} · ${dates[i]}</title></circle>`);});
 const title=kind==='rating'?'Virtual rating history':kind==='difficulty'?'Daily difficulty sum':'Daily problems solved';
 return `<div class="panel chart"><div class="spread"><h2>${title}</h2>${icon('chart',16)}</div><div class="small">${kind==='rating'?'Starting rating: 0':kind==='difficulty'?'Sum of accepted problem ratings':'Unique accepted problems per day'}</div><div class="legend">${MEMBERS.map(m=>`<span><i class="dot" style="--mc:${color(m)}"></i>${m.name}</span>`).join('')}</div><svg viewBox="0 0 ${w} ${h}" role="img" aria-label="${title} line chart">${svg}</svg></div>`;
}
function demo(){return `<div class="demo"><div class="spread"><div><div class="tiny" style="color:var(--gold)">INTERACTIVE DEMO</div><div class="small">Simulate team events without connecting Codeforces.</div></div><span class="small"><i class="dot" style="--mc:${state.online?'var(--green)':'var(--gold)'}"></i>${state.online?'Online':'Offline'}</span></div><div class="row wrap"><select id="actor" aria-label="Simulated member">${opts(MEMBERS.map(m=>[m.id,m.name]),ui.actor)}</select>${btn('Simulate AC','simac','check')}${btn('Simulate Contest','simstart','swords','primary',!!active(ui.actor))}${btn('Finish Contest','simfinish','flag','',!active(ui.actor))}${btn('Simulate Login','login','login')}${btn(state.online?'Go offline':'Go online','online','wifi')}</div></div>`;}
function dashboard(){const a=MEMBERS.map(m=>metrics(state,m.id)),solves=sum(a.map(x=>x.solved)),difficulty=sum(a.map(x=>x.difficulty)),rated=sum(a.map(x=>x.rated));return heading('WORKSPACE / OVERVIEW','Team Dashboard','Train together. Come back stronger.',btn('Random Problem','go:random','shuffle','primary'))+`<div class="hero metal"><div class="engraving">&lt;/&gt;</div><div class="eyebrow">HCMUS · ICPC · METALLIC EDITION</div><h2>HCMUS-DoiTuongThuy <strong>rửa hận</strong></h2><div class="tiny">THREE MEMBERS. ONE TEAM.</div><div class="stripe"></div></div>${live?'':demo()}<div class="grid4">${metric('total','Total solves',solves,live?'Catalog solves since first login':'Since tracking started','var(--green)')}${metric('difficulty','Difficulty sum',difficulty,'Across all members','var(--gold)',true)}${metric('avg','Avg. difficulty',rated?Math.round(difficulty/rated):0,'Per rated solve','var(--member2)')}${metric('active','Active contests',state.sessions.filter(s=>s.end>Date.now()).length,live?'Unrated practice sessions':'Demo virtual sessions','var(--accent)')}</div><div class="spread section"><h2>Team members / 03</h2>${btn('Leaderboard','go:leaderboard','users')}</div><div class="grid3">${MEMBERS.map(memberCard).join('')}</div><div class="spread section"><div><h2>Training activity</h2><div class="small">Daily · UTC+7</div></div>${tabs([7,14,30],ui.period,'period')}</div><div class="grid2">${chart('solved')}${chart('difficulty')}</div>${feed()}`;}
function tags(p){return [...new Set([...p.officialTags,...p.customTags])];}
function pool(f){return catalog.problems.filter(p=>(`${code(p)} ${p.name}`).toLowerCase().includes(f.q.toLowerCase())&&(!f.min||p.rating!=null&&p.rating>=Number(f.min))&&(!f.max||p.rating!=null&&p.rating<=Number(f.max))&&(f.topic==='All topics'||(f.tagMode==='cf'?p.officialTags.includes(f.topic):p.skills?.has(f.topic)))&&(f.year==='All years'||p.year===Number(f.year))&&(f.status==='Any status'||f.status==='Unsolved by me'&&!hasSolved(state.viewer,p.id)||f.status==='Unsolved by team'&&!MEMBERS.some(m=>hasSolved(m.id,p.id))||f.status==='Solved by me'&&hasSolved(state.viewer,p.id)||f.status==='Bookmarked'&&marks().includes(p.id)));}
function filters(f,k){
 const ratings=[['','Any rating'],...Array.from({length:33},(_,i)=>800+i*100)];
 const mode=f.tagMode;
 const prefix=mode==='topic'?'group:':'skill:';
 const choices=mode==='cf'
  ? [...new Set(catalog.problems.flatMap(p=>p.officialTags))].sort().map(t=>[t,t])
  : [...(catalog.topicOptions||[])].filter(([id])=>id.startsWith(prefix))
    .map(([id,label])=>[id,label.replace(/^(Topic|Training) \u00b7 /,'')]).sort((a,b)=>a[1].localeCompare(b[1]));
 const topics=[['All topics',mode==='topic'?'All topics':mode==='training'?'All training tags':'All CF tags'],...choices];
 const years=['All years',...[...new Set(catalog.problems.map(p=>p.year))].sort((a,b)=>b-a)];
 const field=(title,key,items)=>`<label class="field">${title}<select data-filter="${k}:${key}">${opts(items,f[key])}</select></label>`;
 return `<div class="panel filters">${k==='filter'?`<input id="problem-search" placeholder="Search problem name or ID…" aria-label="Search problems" value="${esc(f.q)}">`:'<h2>Problem constraints</h2>'}
 <div class="fields">${field('Min rating','min',ratings)}${field('Max rating','max',ratings)}
 ${field('Filter mode','tagMode',[['topic','Topic'],['training','Training'],['cf','CF']])}
 ${field(mode==='topic'?'Topic':'Tag','topic',topics)}${field('Contest year','year',years)}
 ${field('Solve status','status',['Any status','Unsolved by me','Unsolved by team','Solved by me','Bookmarked'])}</div>
 ${f.min&&f.max&&Number(f.min)>Number(f.max)?'<p class="small danger">Minimum rating must not exceed maximum rating.</p>':''}
 <div class="spread"><label class="check"><input type="checkbox" data-filter="${k}:hide" ${f.hide?'checked':''}>Hide tags</label>${btn('Reset','reset:'+k,'refresh')}</div></div>`;
}
function trainingTags(p) {
 const badges=tags(p).map(t=>`<span class="tag">${esc(t)}</span>`).join('');
 if(!p.archive)return badges;
 const official=p.officialTags.map(t=>`<span class="tag">${esc(t)}</span>`).join('');
 const evidence=p.assignments.map(a=>`<p><b>${esc(catalog.tagNames[a.tag_id].name)}</b> · ${esc(a.role)}<br>${esc(a.reason)} ${link(a.source_url,'Solution','event-link')}</p>`).join('');
 return official+(evidence?`<details><summary>Training tags (${p.assignments.length})</summary>${evidence}</details>`:'<div class="small">Training tags pending review</div>');
}
function problemRows(){const a=pool(ui.filter);return a.length?a.slice(0,ui.problemLimit).map(p=>`<tr><td><button ${''} class="iconbtn" title="Bookmark ${esc(code(p))}" aria-label="Bookmark ${esc(code(p))}" aria-pressed="${marks().includes(p.id)}" data-action="mark:${esc(p.id)}" style="color:${marks().includes(p.id)?'var(--gold)':'var(--muted)'}">${icon('bookmark',14)}</button></td><td>${link(problemUrl(p),p.name,'problem-name')}<div class="small">${code(p)} · ${p.year}</div></td><td class="mono">${p.rating??'—'}</td>${ui.filter.hide?'':`<td style="white-space:normal;min-width:145px">${trainingTags(p)}</td>`}${MEMBERS.map(m=>`<td style="text-align:center;color:${hasSolved(m.id,p.id)?'var(--green)':'var(--muted)'}" title="${m.name}: ${hasSolved(m.id,p.id)?'Solved':'Unsolved'}">${icon(hasSolved(m.id,p.id)?'check':'circle',15)}</td>`).join('')}<td>${link(problemUrl(p),'Open','btn')}</td></tr>`).join(''):`<tr><td colspan="${ui.filter.hide?7:8}" class="empty">No matching problems.</td></tr>`;}
function moreProblems(){return pool(ui.filter).length>ui.problemLimit?btn('Show more problems','more-problems'):'';}
function problemset(){return heading('PRACTICE / LIBRARY','Problemset','Choose a problem and open the original on Codeforces.',btn('Random','go:random','shuffle','primary'))+filters(ui.filter,'filter')+`<div id="problem-count" class="small" style="margin-bottom:10px">${pool(ui.filter).length} matching problems · ${esc(catalog.source)}</div><div class="panel tablewrap"><table><thead><tr><th></th><th>Problem</th><th>Rating</th>${ui.filter.hide?'':'<th>Tags</th>'}${MEMBERS.map(m=>`<th style="color:${color(m)};text-align:center">${m.name}</th>`).join('')}<th>Codeforces</th></tr></thead><tbody id="problem-rows">${problemRows()}</tbody></table></div><div id="more-problems">${moreProblems()}</div><div class="notice">${live?'Team activity is stored in Supabase.':'Team activity is simulated in demo mode.'} External links point to Codeforces.</div>`;}
const drawDuration = 1500;
let drawTimer = null, drawStarted = 0;

function cancelDraw() {
  clearTimeout(drawTimer);
  drawTimer = null;
}

function drawProblem() {
  if (drawTimer !== null || cancelling || !pool(ui.random).length) return;
  drawStarted = performance.now();
  drawTimer = setTimeout(async () => {
    drawTimer = null;
    const matches = pool(ui.random);
    const alternatives = matches.filter(p => p.id !== ui.pick);
    const choices = alternatives.length ? alternatives : matches;
    const chosen=choices[Math.floor(Math.random()*choices.length)]?.id;
    if(!chosen)return render();
    if(!live){ui.pick=chosen;return render();}
    try{attemptVersion++;const next=await client.rpc('start_training',{problem_key:chosen,request_id:crypto.randomUUID()});attemptVersion++;attempt=next;ui.pick=attempt.problem_id;checkMessage='';}
    catch{generic('Could not start timer','Please pick again.','var(--gold)');}
    render();
  }, drawDuration);
  render();
}

function randomTagKey(){return attempt?.problem_id===ui.pick?attempt.id:ui.pick;}
function randomTagsShown(){return ui.randomTags?.key===randomTagKey()?ui.randomTags.visible:!ui.random.hide;}
function randomResult() {
  if (drawTimer !== null) {
    const elapsed = Math.min(performance.now() - drawStarted, drawDuration);
    return `<div class="draw-deck" aria-hidden="true">
      <i class="draw-card"></i><i class="draw-card"></i><i class="draw-card">${icon('shuffle',27)}</i>
    </div><h2 role="status">Drawing a problem…</h2>
    <div class="draw-track" aria-hidden="true"><i style="animation-duration:${drawDuration}ms;animation-delay:-${elapsed}ms"></i></div>`;
  }
  const p = problem(ui.pick);
  if (!p) return `<div class="result-icon">${icon('shuffle',32)}</div><h2>Ready to solve?</h2><div class="small">Set constraints and pick a problem.</div>`;
  const showTags=randomTagsShown();
  return `<div class="challenge-summary"><div class="result-icon">${icon('book',30)}</div><div class="small">${code(p)} · ${p.year}</div><h1>${link(problemUrl(p),p.name,'problem-name')}</h1><div class="num" style="color:var(--gold)">${p.rating??'—'}</div>
  <button type="button" class="btn" data-action="random-tags" aria-expanded="${showTags}" aria-controls="random-problem-tags">${icon('book',15)}${showTags?'Hide tags':'Show tags'}</button>
  <div id="random-problem-tags" ${showTags?'':'hidden'}>${showTags?(trainingTags(p)||'<span class="small">No tags available.</span>'):''}</div>
  ${link(problemUrl(p),'Open in Codeforces','btn primary')}</div>`;
}

let attempt=null,checking=false,cancelling=false,attemptVersion=0,checkMessage='',celebrateUntil=0;
function attemptPanel(){
 if(drawTimer!==null||!attempt||attempt.state==='abandoned'||attempt.problem_id!==ui.pick)return '';
 const accepted=attempt.state==='accepted';
 return `<div class="attempt ${accepted?'accepted':''} ${Date.now()<celebrateUntil?'ac-burst':''}">
 <div class="small">${accepted?'ACCEPTED':'TIME ELAPSED'}</div>
 <div class="timer mono" data-elapsed>${elapsedTime()}</div>
 ${accepted?'<div class="ac-seal">✓</div><h2>Accepted. Well done!</h2>':`<div class="row wrap" style="justify-content:center">${btn(checking?'Checking…':'Check AC','check-ac','check','primary',checking||cancelling)}${btn(cancelling?'Cancelling…':'Cancel problem','cancel-problem','x','',cancelling)}</div>`}
 <p class="small" role="status">${esc(checkMessage)}</p></div>`;
}
function elapsedTime(){
 if(!attempt)return '00:00:00';
 const seconds=Math.max(0,Math.floor(((attempt.finished_at?Date.parse(attempt.finished_at):Date.now())-Date.parse(attempt.started_at))/1000));
 return formatSeconds(seconds);
}
function formatSeconds(seconds){
 return [Math.floor(seconds/3600),Math.floor(seconds%3600/60),Math.floor(seconds%60)].map(n=>String(n).padStart(2,'0')).join(':');
}
async function refreshAttempt(force=false){
 if(cancelling&&!force)return;
 const version=attemptVersion;
 const next=await client.rpc('training_status');
 if(version!==attemptVersion||cancelling&&!force)return;
 applyAttempt(next);
}
function applyAttempt(next){
 if(next?.state==='abandoned'){
  if(ui.pick===next.problem_id||ui.pick===attempt?.problem_id)ui.pick=null;
  attempt=null;return;
 }
 if(next?.state==='accepted'&&attempt?.id===next.id&&attempt.state!=='accepted'){
  celebrateUntil=Date.now()+5000;
  generic('Accepted!','Your timer has stopped.','var(--green)','check');
 }
 attempt=next;
 if(attempt)ui.pick=attempt.problem_id;
}
async function cancelProblem(){
 if(cancelling||!attempt||attempt.state!=='active')return;
 cancelling=true;attemptVersion++;render();
 try{
  const next=await client.rpc('cancel_training',{attempt_key:attempt.id});
  attemptVersion++;checkMessage='';applyAttempt(next);
  await refreshAttempt(true);
 }catch{checkMessage='Could not cancel the problem. Please try again.';}
 finally{cancelling=false;render();}
}
async function checkAcceptance(manual=false){
 if(checking)return;
 checking=true;if(manual)render();
 try{
  const response=await client.checkAC(manual);
  checkMessage=response.status==='handle_required'?'Ask the team owner to link your Codeforces handle to verify acceptance.':
   response.status==='pending'?'No accepted submission yet. Checking automatically every 30 seconds.':
   response.status==='cooldown'?'The next check will run shortly.':'';
  await refreshAttempt();await refreshWorkspace();
 }catch{checkMessage='Codeforces check unavailable. Retrying automatically.';}
 finally{checking=false;render();}
}
let acPage={rows:[],has_more:false},acAll=false,acCursor=null,acPrevious=[],acLoading=false;
async function fetchACPage(cursor=acCursor){
 return client.rpc('accepted_history',{page_size:acAll?50:10,before_time:cursor?.submitted_at??null,
  before_member:cursor?.member_id??null,before_submission:cursor?.cf_submission_id??null});
}
async function changeACPage(action){
 if(acLoading)return;
 acLoading=true;
 if(refreshing)await refreshing.catch(()=>{});
 const previous={all:acAll,cursor:acCursor,stack:[...acPrevious]};
 if(action==='all'){acAll=true;acCursor=null;acPrevious=[];}
 if(action==='recent'){acAll=false;acCursor=null;acPrevious=[];}
 if(action==='next'){const last=acPage.rows.at(-1);if(!last||!acPage.has_more)return;acPrevious.push(acCursor);acCursor=last;}
 if(action==='previous'){if(!acPrevious.length)return;acCursor=acPrevious.pop();}
 render();
 try{acPage=await fetchACPage();}
 catch{acAll=previous.all;acCursor=previous.cursor;acPrevious=previous.stack;generic('Could not load AC history','Please try again.','var(--gold)');}
 finally{acLoading=false;render();}
}
function recentAC(){
 return `<section class="recent-ac" aria-labelledby="recent-ac-heading">
 <div class="spread section"><h2 id="recent-ac-heading">${acAll?'All AC submissions':'Recent AC'}</h2>
 ${live?btn(acAll?'Back to recent':'View all',acAll?'ac-recent':'ac-all','','',acLoading||!partReady('history')||!state):''}</div>
 <p class="small" style="margin-bottom:12px">All team members · Since tracking started · UTC+7</p>
 <div class="recent-ac-list" aria-busy="${acLoading||!partReady('history')&&startup.history!=='failed'}">${!partReady('history')?loadingPart('history'):acPage.rows.length?acPage.rows.map(e=>{
  const m=MEMBERS[e.member_order-1],p=problem(e.problem_id)||(e.name?{contestId:e.contest_id,index:e.problem_index,name:e.name,source:e.contest_id>=100000?'gym':'cf'}:null),at=Date.parse(e.submitted_at);
  const stamp=new Intl.DateTimeFormat('en-GB',{timeZone:TZ,day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false}).format(new Date(at));
  return `<article class="panel recent-ac-row">
  <div class="ac-problem-info">
  <h3>${p?link(problemUrl(p),p.name,'ac-problem'):esc(e.problem_id)}</h3>
  <div class="ac-author"><div class="avatar" style="--mc:var(--ac-initial${m.color})" aria-hidden="true">${m.id==='duc'?'D':m.initial}</div><b style="color:${color(m)}">${esc(m.name)}</b><span class="success">${icon('check',15)}</span><span class="small mono">${p?esc(code(p)):esc(e.problem_id)}</span></div></div>
  <dl class="ac-metrics"><div><dt>Difficulty</dt><dd class="mono ac-difficulty" data-ac-difficulty>${e.rating??'—'}</dd></div>
  <div><dt>Solve time</dt><dd class="mono ac-duration" data-ac-duration ${e.duration_seconds==null?'title="No timed session recorded for this submission"':''}>${e.duration_seconds==null?'—':formatSeconds(e.duration_seconds)}</dd></div></dl>
  <div class="ac-card-footer"><span class="small">Submission #${esc(e.cf_submission_id)}</span>
  <div class="recent-ac-time"><time class="small" datetime="${new Date(at).toISOString()}" title="${esc(stamp)} UTC+7">${esc(stamp)}</time>
  <span class="small" data-ac-at="${at}">${relative(at)}</span></div></div></article>`;
 }).join(''):`<div class="panel empty">${live?'No accepted submissions yet.':'Real Codeforces submissions appear here after the team signs in.'}</div>`}</div>
 ${acAll?`<div class="spread" style="margin-top:12px">${btn('Previous','ac-previous','','',acLoading||!acPrevious.length)}${btn('Next','ac-next','','',acLoading||!acPage.has_more)}</div>`:''}</section>`;
}
function random() {
 const ready=partReady('catalog')&&partReady('team');
 const count=ready?pool(ui.random).length:0;
 return `<section class="random-stage">
 <div class="row wrap" style="justify-content:center">${btn('Pick random problem','pick','shuffle','primary',!count||drawTimer!==null||cancelling)}
 <button type="button" class="btn" data-action="constraints" ${ready?'':'disabled'} aria-expanded="${ui.constraints}" aria-controls="random-constraints">
 ${icon('settings',15)}${ui.constraints?'Hide constraints':'Constraints'}
 <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="${ui.constraints?'m4 10 4-4 4 4':'m4 6 4 4 4-4'}"/></svg>
 </button></div>
 <div id="random-constraints" ${ui.constraints?'':'hidden'}>${ui.constraints?filters(ui.random,'random'):''}</div>
 <div class="panel result" aria-live="polite">${ready?randomResult()+attemptPanel():loadingPart(!partReady('catalog')?'catalog':'team')}</div>
 ${ready?`<div class="small">${count} matching problems</div>`:''}</section>${recentAC()}`;
}
function sessionCard(s){const c=contest(s.contest),m=member(s.member);if(!c||!m)return '';const a=c.archive?c.slots.map(slot=>({...problem(slot.problemId),contestId:c.id,index:slot.index})):catalog.problems.filter(p=>p.contestId===c.id);return `<div class="panel pad"><div class="spread wrap"><div><div class="eyebrow">ACTIVE VIRTUAL · ${m.name}</div><h2>${esc(c.name)}</h2></div><div class="row wrap">${link(contestUrl(c),'Open contest','btn primary')}${s.member===state.viewer?btn('End session','finish:'+(live?s.id:s.member),'flag'):''}</div></div><div class="small" style="margin-top:14px">TIME REMAINING${live?'':' (DEMO)'}</div><div class="timer mono" data-timer="${s.id}">00:00:00</div>${a.length?`<div class="panel tablewrap" style="margin-top:12px"><table><thead><tr><th>Problem${c.archive?'':' (sample subset)'}</th><th>Rating</th><th>${live?'Tracking':'Local status'}</th><th></th></tr></thead><tbody>${a.map(p=>`<tr><td>${link(problemUrl(p),code(p)+' — '+p.name,'problem-name')}</td><td>${p.rating??'—'}</td><td>${live?'Unrated practice':state.solves.some(x=>x.member===s.member&&x.problem===p.id&&x.at>=s.start&&x.at<=s.end)?'<span class="success">Accepted</span>':'<span class="small">Not attempted</span>'}</td><td>${link(problemUrl(p),'Open','btn')}</td></tr>`).join('')}</tbody></table></div>`:''}</div>`;}
function virtual(){const a=catalog.contests.filter(c=>`${c.id} ${c.name}`.toLowerCase().includes(ui.contestQuery.toLowerCase())).slice().sort((a,b)=>b.year-a.year||b.id-a.id);return heading('COMPETE / VIRTUAL','Virtual Contest','Practice with past Codeforces contests. Rating starts at zero.')+`<div class="grid3" style="margin-bottom:18px">${metric('vr','Virtual rating',0,'Newbie','var(--gold)')}${metric('sessions','Finished sessions',state.history.filter(s=>s.member===state.viewer).length,live?'Unrated practice':'Unrated demo','var(--green)')}${metric('vc','Active team sessions',state.sessions.filter(s=>s.end>Date.now()).length,live?'Team timers':'Local timer','var(--accent)')}</div>${state.sessions.length?`<div class="stack" style="margin-bottom:19px">${state.sessions.map(sessionCard).join('')}</div>`:''}<div class="spread section"><h2>Available contests</h2><span class="small">${a.length} contests</span></div><input id="contest-search" aria-label="Search contests" placeholder="Search contest name or ID…" value="${esc(ui.contestQuery)}" style="margin-bottom:12px"><div class="grid2" id="contest-list">${contestCards(a)}</div><div class="notice">${live?'Start virtual saves an unrated practice timer for your team.':'Start virtual creates a local timer only.'} Open the actual contest to register for virtual participation and submit on Codeforces. Seed contests use illustrative durations and problem subsets.</div>`;}
function contestCards(a){return a.length?a.map(c=>`<div class="panel pad"><div class="eyebrow">${esc(c.kind)} · ${c.year} · #${c.id}</div><h2>${esc(c.name)}</h2><div class="small" style="margin:8px 0 13px">${c.duration} min · ${c.archive?c.slots.length+' problems':catalog.problems.filter(p=>p.contestId===c.id).length+' sample problems'}</div><div class="row wrap">${link(contestUrl(c),'Open contest','btn')}${btn('Start virtual','start:'+c.id,'swords','primary',!!active(state.viewer))}</div></div>`).join(''):'<div class="panel empty">No matching contests.</div>';}
function analytics(){const topics=[...new Set(catalog.problems.flatMap(p=>p.customTags))].sort();return heading('INSIGHTS / PROGRESS','Analytics','Explore daily progress and topic coverage.',tabs([7,14,30],ui.period,'period'))+`<div class="grid2">${chart('solved')}${chart('difficulty')}</div><div style="margin-top:13px">${chart('rating')}</div><div class="section"><h2>Algorithm coverage</h2><p class="small">A problem may count toward several topics.</p></div><div class="panel tablewrap"><table><thead><tr><th>Topic</th>${MEMBERS.map(m=>`<th style="color:${color(m)}">${m.name}</th>`).join('')}</tr></thead><tbody>${topics.map(t=>`<tr><td>${esc(t)}</td>${MEMBERS.map(m=>{const n=catalog.problems.filter(p=>p.customTags.includes(t)&&hasSolved(m.id,p.id)).length;return `<td><div class="row"><div class="skillbar" style="--mc:${color(m)}"><i style="width:${Math.min(100,n/5*100)}%"></i></div><span class="mono">${n}</span></div></td>`;}).join('')}</tr>`).join('')}</tbody></table></div>`;}
function leaderboard(){const a=MEMBERS.map(m=>({...m,...metrics(state,m.id),rating:0}));a.sort((x,y)=>y[ui.sort]-x[ui.sort]);return heading('TEAM / RANKINGS','Leaderboard','Compare progress across the team.')+`<div class="spread section"><h2>Team rankings</h2><select id="sort" style="width:165px" aria-label="Sort leaderboard">${opts([['rating','Virtual rating'],['solved','Problems solved'],['difficulty','Difficulty sum']],ui.sort)}</select></div><div class="panel tablewrap"><table><thead><tr><th>Rank</th><th>Member</th><th>Virtual rating</th><th>CF rating${live?'':' (demo)'}</th><th>Solved</th><th>Difficulty sum</th></tr></thead><tbody>${a.map((m,i)=>`<tr><td class="mono">#${a.findIndex(x=>x[ui.sort]===m[ui.sort])+1}</td><td><div class="row">${avatar(m)}<div><b>${m.name}</b><div class="small">${rank(m.rating)}</div></div></div></td><td>${m.rating}</td><td>${cfRating(m)}</td><td>${m.solved}</td><td>${fmt(m.difficulty)}</td></tr>`).join('')}</tbody></table></div>`;}
function settings(){const pref=(title,desc,id,v)=>`<div class="spread"><div><b>${title}</b><div class="small">${desc}</div></div><label class="check"><input type="checkbox" id="${id}" ${v?'checked':''}>On</label></div>`;return heading('WORKSPACE / CONFIGURATION','Settings','Make the arena yours.')+`<div class="stack"><div class="panel pad"><h2>Appearance</h2><div class="rule"></div><div class="spread"><div><b>Metallic theme</b><div class="small">${state.theme==='light'?'Pearl Silver':'Ruby Steel'}</div></div>${btn('Toggle theme','theme',state.theme==='light'?'sun':'moon')}</div><div class="rule"></div>${pref('Motion & metallic shimmer','Reflection sweep, animated charts and AC effects. No star sparkles.','motion',state.motion)}</div><div class="panel pad"><h2>Notifications</h2><div class="rule"></div>${pref('In-app pop-up notifications',live?'On sign-in and during use.':'On demo login and while online.','toast-setting',state.toasts)}<div class="rule"></div><div class="spread"><span>Duration · hover to pause</span><b>7 seconds</b></div><div class="rule"></div><div class="spread"><span>Sound</span><span>Off</span></div></div><div class="panel pad"><h2>Codeforces handles</h2><p class="small">${live?'Verified by the team administrator.':'Not verified; saved locally for future integration.'}</p>${MEMBERS.map(m=>`<div class="row" style="margin-top:13px">${avatar(m)}<label class="field grow">${m.name}<input ${live?'readonly':''} data-handle="${m.id}" maxlength="40" value="${esc(state.handles[m.id])}" placeholder="Codeforces handle"></label></div>`).join('')}<div style="margin-top:14px">${live?'':btn('Save handles','save-handles','check','primary')}</div><div class="rule"></div><div class="spread"><span>Initial virtual rating</span><b>0</b></div><div class="rule"></div><div class="spread"><span>${live?'Tracking start':'Demo tracking start'}</span><span>${dateKey(live?state.ownStart:state.startedAt)}</span></div><div class="rule"></div><div class="spread"><span>Timezone</span><span>${TZ}</span></div></div>${live?'':`<div class="panel pad"><h2>Demo storage</h2><p class="small" style="margin:8px 0">Progress is stored on this browser only. Reset restores the original fixture; this is not a real account deletion.</p>${btn('Reset demo data','reset-demo','refresh')}</div>`}</div>`;}
const views={dashboard,problemset,random,virtual,analytics,leaderboard,settings};
function demoBanner(){
 return live?'':`<div class="notice spread wrap" style="margin:0 0 15px"><span><b>Demo mode.</b> Sample activity is stored only in this browser. It is not the team’s data.</span>${CONFIG.mode==='live'?`<a class="btn primary" href="${esc(location.pathname)}">Sign in</a>`:''}</div>`;
}
function pageContent(){
 if(ui.page==='random')return random();
 const waiting=!partReady('team')?'team':!partReady('catalog')&&!['settings','leaderboard'].includes(ui.page)?'catalog':null;
 return waiting?`<h1>${nav.find(([key])=>key===ui.page)[1]}</h1><div class="panel pad">${loadingPart(waiting)}</div>`:views[ui.page]();
}
function render(enter=false,charts=false){if(!state&&!entered)return;const old={};root.querySelectorAll('[data-counter]').forEach(e=>old[e.dataset.counter]=Number(e.dataset.value));animateCharts=charts;const prefs=state||entryPrefs;document.documentElement.dataset.theme=prefs.theme;document.documentElement.dataset.motion=prefs.motion&&!reduced()?'on':'off';const m=state&&member(state.viewer);root.innerHTML=`<div class="shell"><main><header class="top"><a class="top-brand" href="#random">${icon('logo',24)}<span>HCMUS Arena</span></a><nav class="top-nav" aria-label="Main navigation">${nav.map(([k,t,i])=>`<a href="#${k}" aria-label="${t}" ${ui.page===k?'aria-current="page"':''}>${icon(i,16)}<span>${t}</span></a>`).join('')}</nav><div class="row">${live?`<span class="small">${m?.name||''}</span>${iconbtn('Sign out','signout','login')}`:`<span class="tiny demo-label">DEMO MODE</span><select id="viewer" class="viewer" style="width:91px" aria-label="Demo signed-in member">${opts(MEMBERS.map(m=>[m.id,m.name]),state.viewer)}</select>`}${state?`${iconbtn('Switch theme','theme',state.theme==='light'?'sun':'moon')}${iconbtn(`Notifications (${unread()} unread)`,'bell','bell',unread()?`<span class="badge">${unread()>99?'99+':unread()}</span>`:'')}${iconbtn(live?'Refresh workspace':'Sync demo','sync','refresh')}`:''}</div>${ui.bell?notificationPanel():''}</header><div class="content ${enter?'enter':''}">${demoBanner()}${pageContent()}<div class="footer">${TEAM.toUpperCase()} · METALLIC EDITION${partReady('catalog')?' · '+esc(catalog.source.toUpperCase()):''}${storageOk?'':' · STORAGE UNAVAILABLE'}</div></div></main></div><div class="toaststack" id="toasts" aria-live="polite"></div>`;if(state?.motion&&!reduced())root.querySelectorAll('[data-counter]').forEach(e=>{const end=Number(e.dataset.value),start=Object.hasOwn(old,e.dataset.counter)?old[e.dataset.counter]:enter?0:end;if(start===end)return;const t=performance.now();e.classList.add('flash');function frame(now){if(!e.isConnected)return;let p=Math.min(1,(now-t)/420),v=Math.round(start+(end-start)*(1-Math.pow(1-p,3)));e.textContent=e.dataset.compact==='1'?compact(v):fmt(v);if(p<1)requestAnimationFrame(frame);}requestAnimationFrame(frame);});drawToasts();updateTimers();}
function drawToasts(){const el=document.querySelector('#toasts');if(!el)return;el.innerHTML=toasts.map(t=>`<div class="toast ${t.type||''}" data-toast="${esc(t.id)}" data-notification-id="${t.event?esc(t.event.id):''}" style="--ec:${t.color}"><div class="toast-body"><div class="etype">${icon(t.icon,20)}${t.type==='ac'?'<i class="particle"></i><i class="particle"></i><i class="particle"></i><i class="particle"></i>':''}</div><div class="grow"><div class="toast-label">${esc(t.label)}</div><div class="toast-title">${esc(t.title)}</div><div class="small">${esc(t.event?notificationDetail(t.event):t.detail)}</div>${t.event?`<div class="small" style="margin-top:5px">${eventLink(t.event)}</div>`:t.inbox?'<button class="textbtn" data-action="inbox">View notifications</button>':''}</div><button class="textbtn" aria-label="Dismiss notification" data-action="dismiss:${esc(t.id)}">${icon('x',15)}</button></div><div class="progress" style="transform:scaleX(${Math.max(0,t.remaining/7000)})"></div></div>`).join('');rememberVisibleNotifications();}
function notificationQueueKey(){return 'arena.notification-queue.'+(slot||state.viewer);}
function persistNotificationQueue(){
 if(!state||toastOwner!==state.viewer)return;
 try{sessionStorage.setItem(notificationQueueKey(),JSON.stringify({
  active:toasts.filter(t=>t.event).map(t=>({event_id:t.event.id,remaining:t.remaining})),
  pending:pendingToasts.map(t=>t.event.id),displayed:[...displayedNotifications]
 }));}catch{storageOk=false;}
}
function restoreNotificationQueue(){
 if(toastOwner===state.viewer)return;
 toastOwner=state.viewer;toasts=[];pendingToasts=[];scheduledNotifications.clear();displayedNotifications.clear();
 try{
  const stored=JSON.parse(sessionStorage.getItem(notificationQueueKey()));
  if(!stored||!state.toasts)return;
  const events=new Map(state.events.filter(recipient).map(e=>[e.id,e]));
  for(const id of stored.displayed||[])if(events.has(id)){displayedNotifications.add(id);scheduledNotifications.add(id);}
  const active=Array.isArray(stored.active)?stored.active.slice(0,1):[];
  for(const saved of [...active,...(stored.pending||[]).map(event_id=>({event_id,remaining:7000}))]){
   const e=events.get(saved.event_id);
   if(!e||pendingToasts.some(t=>t.event.id===e.id))continue;
   scheduledNotifications.add(e.id);
   pendingToasts.push({...eventToast(e,true),remaining:Number.isFinite(saved.remaining)?Math.min(7000,Math.max(1,saved.remaining)):7000});
  }
 }catch{storageOk=false;}
}
function advanceNotifications(){
 if(document.hidden||!state?.online||!state.toasts||toasts.some(t=>t.event)||!pendingToasts.length)return false;
 toasts=[{...pendingToasts.shift(),visible:false,paused:false},...toasts.filter(t=>!t.event).slice(0,2)];
 return true;
}
function queueUnreadNotifications(offline=false){
 if(!state?.online||!state.toasts||live&&!liveUpdatesStarted)return;
 for(const e of state.events.filter(e=>recipient(e)&&!read(e)).sort((a,b)=>a.at-b.at||a.id.localeCompare(b.id))){
  if(scheduledNotifications.has(e.id))continue;
  scheduledNotifications.add(e.id);pendingToasts.push(eventToast(e,offline));
 }
 if(advanceNotifications())drawToasts();
 persistNotificationQueue();
}
function addToast(t){
 if(t.event){
  if(scheduledNotifications.has(t.event.id))return;
  scheduledNotifications.add(t.event.id);pendingToasts.push(t);advanceNotifications();
 }else toasts=[...toasts.filter(t=>t.event),t,...toasts.filter(t=>!t.event)].slice(0,3);
 drawToasts();persistNotificationQueue();
}
function generic(title,detail,color='var(--green)',i='check'){addToast({id:id(),label:'WORKSPACE',title,detail,color,icon:i,remaining:7000,paused:false});}
function notificationDetail(e){return eventDetail(e)+(problem(e.problem)&&e.type==='ac'?` · +${difficultyFor(e)} difficulty`:'');}
function eventToast(e,offline=false){const t=types[e.type];return {id:id(),event:e,type:e.type,label:(offline?'WHILE YOU WERE AWAY · ':'')+t.label,title:member(e.member).name+' '+t.verb,color:t.c,icon:t.i,remaining:7000,paused:false};}
function login(showEmpty=true){state.online=true;restoreNotificationQueue();save();render();if(!state.toasts)return;queueUnreadNotifications(true);if(showEmpty&&!unread()&&!toasts.some(t=>t.event))generic('Welcome back','No unread team events.');}
function push(type,memberId,fields){const e={id:id(),type,member:memberId,at:Date.now(),...fields};state.events.unshift(e);save();render(false,type==='ac');if(state.online&&state.toasts&&memberId!==state.viewer)addToast(eventToast(e));}
function simulateAC(m){const p=catalog.problems.find(p=>p.rating>=1400&&!hasSolved(m,p.id));if(!p){generic('No remaining sample problems','Choose another member.','var(--gold)','book');return;}state.solves.push({member:m,problem:p.id,at:Date.now(),rating:p.rating});if(ui.pick&&attempt?.problem_id!==ui.pick&&!pool(ui.random).some(p=>p.id===ui.pick))ui.pick=null;push('ac',m,{problem:p.id});}
function start(m,c){if(!c||active(m))return;const now=Date.now();state.sessions.push({id:id(),member:m,contest:c.id,start:now,end:now+c.duration*60000});push('start',m,{contest:c.id});}
function finish(m){const s=state.sessions.find(s=>s.member===m);if(!s)return;state.sessions=state.sessions.filter(x=>x.id!==s.id);state.history.push({...s,finishedAt:Math.min(Date.now(),s.end),rated:false});push('finish',m,{contest:s.contest});}
function updateTimers(){root.querySelectorAll('[data-timer]').forEach(e=>{const s=state.sessions.find(x=>x.id===e.dataset.timer);if(!s)return;let n=Math.max(0,Math.ceil((s.end-Date.now())/1000));e.textContent=[Math.floor(n/3600),Math.floor(n%3600/60),n%60].map(v=>String(v).padStart(2,'0')).join(':');});}
function expireSessions(){const expired=state.sessions.filter(s=>s.end<=Date.now());for(const s of expired)finish(s.member);}
let last=Date.now(),lastToastSave=0;
setInterval(()=>{
 const now=Date.now(),dt=Math.min(250,Math.max(0,now-last));last=now;
 let changed=false;
 if(!document.hidden)for(const t of toasts){
  if(!t.paused&&t.visible)t.remaining-=dt;
  const el=root.querySelector(`[data-toast="${t.id}"] .progress`);
  if(el)el.style.transform=`scaleX(${Math.max(0,t.remaining/7000)})`;
  if(t.remaining<=0)changed=true;
 }
 if(changed)toasts=toasts.filter(t=>t.remaining>0);
 if(advanceNotifications())changed=true;
 if(changed){drawToasts();persistNotificationQueue();}
 if(now-lastToastSave>=1000){persistNotificationQueue();lastToastSave=now;}
 if(state){updateTimers();if(!live)expireSessions();}
},150);
document.addEventListener('visibilitychange',()=>{
 last=Date.now();for(const t of toasts){t.visible=false;t.paused=false;}
 if(!document.hidden){queueUnreadNotifications(true);drawToasts();void readOpenedNotifications();}
 persistNotificationQueue();
});
function pause(e,value){const x=e.target.closest('[data-toast]');if(x){const t=toasts.find(t=>t.id===x.dataset.toast);if(t)t.paused=value;}}
root.addEventListener('pointerover',e=>pause(e,true));root.addEventListener('pointerout',e=>{const x=e.target.closest('[data-toast]');if(x&&(!e.relatedTarget||!x.contains(e.relatedTarget)))pause(e,false);});root.addEventListener('focusin',e=>pause(e,true));root.addEventListener('focusout',e=>{const x=e.target.closest('[data-toast]');if(x&&(!e.relatedTarget||!x.contains(e.relatedTarget)))pause(e,false);});
function navigate(page){if(!Object.hasOwn(views,page))return;if(location.hash==='#'+page){ui.page=page;ui.bell=false;render(true,true);}else location.hash=page;}
window.addEventListener('hashchange',()=>{cancelDraw();ui.page=Object.hasOwn(views,location.hash.slice(1))?location.hash.slice(1):'dashboard';ui.bell=false;render(true,true);window.scrollTo(0,0);});
root.addEventListener('click',e=>{const b=e.target.closest('[data-action]');if(!b||b.disabled)return;const [k,...parts]=b.dataset.action.split(':'),v=parts.join(':');
 if(entered&&k==='signout'){void liveAction(k);return;}
 if(entered&&k==='retry'&&Object.hasOwn(startup,v)){void loadPart(v);return;}
 if(!state)return;
 if(live){
   if(['mark','start','finish','signout','sync'].includes(k)){void liveAction(k,v);return;}
   if(['simac','simstart','simfinish','login','online','save-handles','reset-demo'].includes(k))return;
 }
 if(k==='go')navigate(v);
 if(k==='theme'){state.theme=state.theme==='dark'?'light':'dark';save();render();}
 if(k==='bell'){ui.bell=!ui.bell;render();if(ui.bell)void readOpenedNotifications();}
 if(k==='inbox'){ui.bell=true;render();void readOpenedNotifications();}
 if(k==='feed'){ui.feed=v;render();}
 if(k==='period'){ui.period=Number(v);render(false,true);}

 if(k==='dismiss'){toasts=toasts.filter(t=>t.id!==v);advanceNotifications();drawToasts();persistNotificationQueue();}
 if(k==='simac')simulateAC(ui.actor);
 if(k==='simstart')start(ui.actor,catalog.contests.find(c=>c.id===1613)||catalog.contests[0]);
 if(k==='simfinish')finish(ui.actor);
 if(k==='start')start(state.viewer,contest(v));
 if(k==='finish'&&v===state.viewer)finish(v);
 if(k==='login')login();
 if(k==='online'){if(state.online){state.online=false;toasts=[];save();render();}else login();}
 if(k==='sync')generic('Demo mode','No live Codeforces synchronization.','var(--gold)','refresh');
 if(k==='more-problems'){ui.problemLimit+=50;render();}
 if(k==='reset'){ui.problemLimit=50;ui[v]=v==='random'?randomDefaults():defaults();if(v==='random'){cancelDraw();ui.pick=null;ui.randomTags=null;}render();}
 if(k==='mark'){const a=marks();state.bookmarks[state.viewer]=a.includes(v)?a.filter(x=>x!==v):[...a,v];save();render();}
 if(k==='pick')drawProblem();
 if(['ac-all','ac-recent','ac-next','ac-previous'].includes(k))void changeACPage(k.slice(3));
 if(k==='constraints'){ui.constraints=!ui.constraints;render();}
 if(k==='random-tags'){ui.randomTags={key:randomTagKey(),visible:!randomTagsShown()};render();}
 if(k==='check-ac')checkAcceptance(true);
 if(k==='cancel-problem')void cancelProblem();
 if(k==='save-handles'){root.querySelectorAll('[data-handle]').forEach(x=>state.handles[x.dataset.handle]=x.value.trim());save();render();generic('Handles saved','Local demo only; not verified.');}
 if(k==='reset-demo'&&window.confirm('Reset all local demo activity and preferences?')){state=newState();ui.filter=defaults();ui.random=randomDefaults();ui.pick=null;save();login();}
});
root.addEventListener('change',e=>{const x=e.target;if(x.id==='actor'){ui.actor=x.value;render();}if(!live&&x.id==='viewer'){cancelDraw();state.viewer=x.value;ui.actor=MEMBERS.find(m=>m.id!==state.viewer).id;ui.pick=null;ui.bell=false;login();}if(x.id==='sort'){ui.sort=x.value;render();}if(x.id==='motion'){state.motion=x.checked;save();render();}if(x.id==='toast-setting'){state.toasts=x.checked;if(!state.toasts){toasts=toasts.filter(t=>!t.event);pendingToasts=[];scheduledNotifications.clear();for(const id of displayedNotifications)scheduledNotifications.add(id);}else queueUnreadNotifications();save();drawToasts();persistNotificationQueue();}if(x.dataset.filter){const [k,f]=x.dataset.filter.split(':');ui.problemLimit=50;ui[k][f]=x.type==='checkbox'?x.checked:x.value;if(f==='tagMode')ui[k].topic='All topics';if(k==='random'){cancelDraw();ui.pick=null;ui.randomTags=null;}render();}});
root.addEventListener('input',e=>{if(e.target.id==='problem-search'){ui.filter.q=e.target.value;ui.problemLimit=50;document.querySelector('#more-problems').innerHTML=moreProblems();document.querySelector('#problem-rows').innerHTML=problemRows();document.querySelector('#problem-count').textContent=`${pool(ui.filter).length} matching problems · ${catalog.source}`;}if(e.target.id==='contest-search'){ui.contestQuery=e.target.value;document.querySelector('#contest-list').innerHTML=contestCards(catalog.contests.filter(c=>`${c.id} ${c.name}`.toLowerCase().includes(ui.contestQuery.toLowerCase())).sort((a,b)=>b.year-a.year||b.id-a.id));}});
window.addEventListener('keydown',e=>{if(e.key==='Escape'&&ui.bell){ui.bell=false;render();}});
function fetchSnapshot(){
 return client.rpc('expire_workspace_sessions').then(()=>client.rpc('workspace_snapshot'));
}
async function readWorkspace(){
   const loadHistory=partReady('history')&&!acCursor&&!acLoading,historyMode=acAll;
   const [rows,history]=await Promise.all([
     fetchSnapshot(),
     loadHistory?fetchACPage(null):Promise.resolve(acPage)
   ]);
   return {rows,history,loadHistory,historyMode};
}
function applyWorkspace({rows,history,loadHistory,historyMode}){
   if(loadHistory&&!acLoading&&!acCursor&&historyMode===acAll)acPage=history;
   const signature=JSON.stringify([rows,acPage]);
   if(state&&snapshotKey===signature)return;
   const next=fromSnapshot(rows,slot);
   const previous=state;
   const prefs=previous?{theme:previous.theme,motion:previous.motion,toasts:previous.toasts}:entryPrefs;
   state={...next,...prefs};
   snapshotKey=signature;
   if(ui.pick&&attempt?.problem_id!==ui.pick&&!pool(ui.random).some(p=>p.id===ui.pick))ui.pick=null;
   toasts=toasts.filter(t=>!t.event||recipient(t.event));
   pendingToasts=pendingToasts.filter(t=>recipient(t.event));
   if(!previous)return;
   render();
   if(ui.bell)void readOpenedNotifications();
   queueUnreadNotifications();
}
async function refreshWorkspace(){
 if(refreshing)return refreshing;
 refreshing=readWorkspace().then(applyWorkspace).finally(()=>{refreshing=null;});
 return refreshing;
}
async function liveAction(action,value){
 if(busy)return;
 busy=true;
 try{
   if(action==='signout'){try{await client.signOut();}finally{location.reload();}return;}
   if(refreshing)await refreshing;
   if(action==='sync')await checkAcceptance(true);
   if(action==='mark')await setBookmark(client,state,slot,value,!marks().includes(value));
   if(action==='start')await client.rpc('start_practice',{contest_key:'cf:'+value,request_id:crypto.randomUUID()});
   if(action==='finish'){
     const session=state.sessions.find(s=>s.id===value&&s.member===state.viewer);
     if(session)await client.rpc('finish_practice',{session_key:session.id});
   }
   await refreshWorkspace();
 }catch(error){
   if(!client.signedIn||error.status===403){location.reload();return;}
   generic('Workspace request failed','Refresh the workspace and try again.','var(--gold)','refresh');
 }finally{busy=false;}
}
async function loadPart(key){
 if(startup[key]==='loading'||partReady(key))return;
 const retrying=startup[key]==='failed';
 startup[key]='loading';
 if(retrying)render();
 try{
   if(key==='history')acPage=await fetchACPage(null);
   if(key==='catalog')catalog=await loadLiveCatalog();
   if(key==='team'){
     const [rows,currentAttempt]=await Promise.all([fetchSnapshot(),client.rpc('training_status')]);
     applyWorkspace({rows});
     applyAttempt(currentAttempt);
   }
   startup[key]='ready';
 }catch{
   startup[key]='failed';
 }
 if(!liveUpdatesStarted&&partReady('team')){
   liveUpdatesStarted=true;
   startLiveUpdates();
 }else if(key==='history'){
   const section=root.querySelector('.recent-ac');
   if(section)section.outerHTML=recentAC();
 }else render();
}
function startLiveUpdates(){
   setInterval(()=>{
    const el=root.querySelector('[data-elapsed]');if(el)el.textContent=elapsedTime();
    root.querySelectorAll('[data-ac-at]').forEach(el=>{el.textContent=relative(Number(el.dataset.acAt));});
   },1000);
   setInterval(()=>checkAcceptance(),30000);
   void checkAcceptance();
   login(false);
   let stale=false;
   const poll=()=>{
     if(document.hidden||busy)return;
     refreshWorkspace().then(()=>{stale=false;queueUnreadNotifications();void readOpenedNotifications();}).catch(error=>{
       if(!client.signedIn||error.status===403){location.reload();return;}
       if(!stale)generic('Workspace refresh delayed','Showing the last loaded data. Retrying automatically.','var(--gold)','refresh');
       stale=true;
     });
   };
   setInterval(poll,15000);
   document.addEventListener('visibilitychange',poll);
   window.addEventListener('online',poll);
}
export async function startApp(){
 if(live){
   entryPrefs=savedPreferences();
   entered=true;
   render();
   for(const key of Object.keys(startup))void loadPart(key);
   return;
 }
 render(true,true);save();expireSessions();if(state.online)setTimeout(()=>{if(state.online)login(false);},550);
 const sample=async()=>loadTrainingArchive(await loadCatalog());
 // On the deployed site the demo browses the same public catalog as members, with no account.
 catalog=CONFIG.mode==='live'?await loadLiveCatalog().catch(sample):await sample();
 render();
}
