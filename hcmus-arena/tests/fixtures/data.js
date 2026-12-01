export const TEAM = 'HCMUS-DoiTuongThuy rửa hận';
export const TZ = 'Asia/Ho_Chi_Minh';
export const MEMBERS = [
 {id:'nhan',name:'Nhân',initial:'N',cfRating:1820,color:0,handle:''},
 {id:'hieu',name:'Hiếu',initial:'H',cfRating:1680,color:1,handle:''},
 {id:'duc',name:'Đức',initial:'Đ',cfRating:1520,color:2,handle:''}
];
// Small hand-curated demo fixture; ratings/tags/year/duration are illustrative, not live API results.
export const CONTESTS = [
 {id:4,name:'Codeforces Beta Round #4 (Div. 2 Only)',kind:'CF',year:2010,duration:120},
 {id:474,name:'Codeforces Round #271 (Div. 2)',kind:'CF',year:2014,duration:120},
 {id:580,name:'Codeforces Round #321 (Div. 2)',kind:'CF',year:2015,duration:120},
 {id:1201,name:'Codeforces Round #577 (Div. 2)',kind:'CF',year:2019,duration:120},
 {id:1613,name:'Educational Codeforces Round 119 (Rated for Div. 2)',kind:'CF',year:2021,duration:120},
 {id:455,name:'Codeforces Round #260 (Div. 2)',kind:'CF',year:2014,duration:120},
 {id:230,name:'Codeforces Round #142 (Div. 2)',kind:'CF',year:2012,duration:120},
 {id:706,name:'Codeforces Round #366 (Div. 2)',kind:'CF',year:2016,duration:120},
 {id:279,name:'Codeforces Round #171 (Div. 2)',kind:'CF',year:2013,duration:120},
 {id:438,name:'Codeforces Round #250 (Div. 1)',kind:'CF',year:2014,duration:120},
 {id:600,name:'Educational Codeforces Round 2',kind:'CF',year:2015,duration:120},
 {id:1114,name:'Codeforces Round #538 (Div. 2)',kind:'CF',year:2019,duration:120},
 {id:375,name:'Codeforces Round #221 (Div. 1)',kind:'CF',year:2013,duration:120},
 {id:71,name:'Codeforces Beta Round #65 (Div. 2)',kind:'CF',year:2011,duration:120}
];
const rows = [
 [4,'A','Watermelon',800,['math','brute force'],['Math']],
 [71,'A','Way Too Long Words',800,['strings','implementation'],['String']],
 [474,'B','Worms',1200,['binary search'],['Binary Search','Prefix Sum']],
 [230,'B','T-primes',1300,['math','number theory'],['Number Theory','Binary Search']],
 [279,'B','Books',1400,['binary search','two pointers'],['Two Pointers','Binary Search']],
 [1613,'A','Long Comparison',900,['math','implementation'],['Math']],
 [1613,'B','Absent Remainder',1100,['math','greedy'],['Greedy']],
 [1613,'C','Poisoned Dagger',1400,['binary search'],['Binary Search on Answer','Binary Search']],
 [1201,'A','Important Exam',800,['greedy','implementation'],['Greedy']],
 [1201,'B','Zero Array',1200,['math','greedy'],['Math']],
 [1201,'C','Maximum Median',1400,['binary search','greedy'],['Binary Search on Answer','Binary Search','Greedy']],
 [455,'A','Boredom',1500,['dp'],['Dynamic Programming']],
 [580,'A','Kefa and First Steps',900,['implementation'],['Implementation']],
 [580,'B','Kefa and Company',1500,['sortings','two pointers'],['Two Pointers']],
 [580,'C','Kefa and Park',1500,['dfs and similar','trees'],['Tree','DFS']],
 [706,'C','Hard problem',1600,['dp','strings'],['Dynamic Programming','String']],
 [580,'D','Kefa and Dishes',1800,['bitmasks','dp'],['Bitmask DP','Dynamic Programming']],
 [1114,'D','Flood Fill',1900,['dp'],['Interval DP','Dynamic Programming']],
 [375,'D','Tree and Queries',2100,['data structures','trees'],['DSU on Tree','Tree']],
 [438,'D','The Child and Sequence',2300,['data structures'],['Segment Tree']],
 [600,'E','Lomsat gelral',2300,['data structures','trees'],['DSU on Tree','Tree']]
];
export const PROBLEMS=rows.map(([contestId,index,name,rating,officialTags,customTags])=>({id:`cf:${contestId}:${index}`,contestId,index,name,rating,year:CONTESTS.find(c=>c.id===contestId).year,officialTags,customTags,source:'cf'}));
export const problemUrl=p=>`https://codeforces.com/${p.source==='gym'?'gym':'problemset/problem'}/${p.contestId}/${p.source==='gym'?'problem/':''}${encodeURIComponent(p.index)}`;
export const contestUrl=c=>`https://codeforces.com/${c.source==='gym'?'gym':'contest'}/${c.id}`;
export const code=p=>`${p.contestId}${p.index}`;
export const dateKey=(ms=Date.now())=>new Intl.DateTimeFormat('en-CA',{timeZone:TZ,year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(ms));
export function daysBefore(n){const today=dateKey(); return Date.parse(today+'T12:00:00+07:00')-n*86400000;}
export function newState(){
 const sets=[[0,1,2,3,6,9,11,12],[0,1,3,4,5,8,13],[0,1,2,5,8,14,15]];
 const offsets=[[6,6,4,4,3,1,0,0],[6,5,5,3,2,2,0],[5,4,4,3,1,1,0]];
 const solves=sets.flatMap((ids,j)=>ids.map((i,k)=>({member:MEMBERS[j].id,problem:PROBLEMS[i].id,at:Math.min(daysBefore(offsets[j][k]),Date.now()-60000),rating:PROBLEMS[i].rating})));
 // Explicit immutable demo tracking anchor; actual server sets at first authenticated login.
 const startedAt=daysBefore(29)-12*3600000;
 const events=[{id:'seed-1',type:'ac',member:'hieu',problem:PROBLEMS[13].id,at:Date.now()-180000},{id:'seed-2',type:'start',member:'duc',contest:1613,at:Date.now()-900000},{id:'seed-3',type:'ac',member:'nhan',problem:PROBLEMS[11].id,at:Date.now()-3600000}];
 // Match demo AC events to actual tracked solve timestamps.
 for(const e of events.filter(e=>e.type==='ac')){const s=solves.find(s=>s.member===e.member&&s.problem===e.problem);if(s)s.at=e.at;}
 return {version:1,viewer:'nhan',theme:'dark',motion:true,toasts:true,online:true,startedAt,handles:Object.fromEntries(MEMBERS.map(m=>[m.id,''])),solves,events,reads:{nhan:['seed-3'],hieu:['seed-1'],duc:['seed-2']},bookmarks:{nhan:[],hieu:[],duc:[]},sessions:[{id:'seed-session-1',member:'duc',contest:1613,start:events[1].at,end:events[1].at+120*60000}],history:[]};
}
export function metrics(state,member){const s=state.solves.filter(x=>x.member===member&&x.at>=state.startedAt);return {solved:s.length,difficulty:s.reduce((a,x)=>a+(x.rating??0),0),rated:s.filter(x=>x.rating!=null).length};}
export function rank(r){return [[3000,'Legendary Grandmaster'],[2600,'International Grandmaster'],[2400,'Grandmaster'],[2300,'International Master'],[2100,'Master'],[1900,'Candidate Master'],[1600,'Expert'],[1400,'Specialist'],[1200,'Pupil'],[-Infinity,'Newbie']].find(([n])=>r>=n)[1];}
