export const TEAM = 'HCMUS-DoiTuongThuy rửa hận';
export const TZ = 'Asia/Ho_Chi_Minh';
export const MEMBERS = [
 {id:'nhan',name:'Nhân',initial:'N',cfRating:null,color:0,handle:''},
 {id:'hieu',name:'Hiếu',initial:'H',cfRating:null,color:1,handle:''},
 {id:'duc',name:'Đức',initial:'Đ',cfRating:null,color:2,handle:''}
];
export const PROBLEMS=[];
export const CONTESTS=[];
export const problemUrl=p=>`https://codeforces.com/${p.source==='gym'?'gym':'problemset/problem'}/${p.contestId}/${p.source==='gym'?'problem/':''}${encodeURIComponent(p.index)}`;
export const contestUrl=c=>`https://codeforces.com/${c.source==='gym'?'gym':'contest'}/${c.id}`;
export const code=p=>`${p.contestId}${p.index}`;
export const dateKey=(ms=Date.now())=>new Intl.DateTimeFormat('en-CA',{timeZone:TZ,year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(ms));
export function daysBefore(n){const today=dateKey(); return Date.parse(today+'T12:00:00+07:00')-n*86400000;}
export function newState(){
 return {version:1,viewer:'nhan',theme:'dark',motion:true,toasts:true,online:true,startedAt:Date.now(),
 handles:{nhan:'',hieu:'',duc:''},solves:[],events:[],reads:{nhan:[],hieu:[],duc:[]},bookmarks:{nhan:[],hieu:[],duc:[]},sessions:[],history:[]};
}
export function metrics(state,member){const s=state.solves.filter(x=>x.member===member&&x.at>=state.startedAt);return {solved:s.length,difficulty:s.reduce((a,x)=>a+(x.rating??0),0),rated:s.filter(x=>x.rating!=null).length};}
export function rank(r){return [[3000,'Legendary Grandmaster'],[2600,'International Grandmaster'],[2400,'Grandmaster'],[2300,'International Master'],[2100,'Master'],[1900,'Candidate Master'],[1600,'Expert'],[1400,'Specialist'],[1200,'Pupil'],[-Infinity,'Newbie']].find(([n])=>r>=n)[1];}
