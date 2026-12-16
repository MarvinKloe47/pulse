export const clone = x => structuredClone(x);
export const fail = code => { throw Object.assign(new Error(code),{code}); };
export const assert = (test,code='INVALID') => { if (!test) fail(code); };
export const localDate = (d=new Date()) => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
export function validDate(s) { if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false; const d=new Date(`${s}T12:00:00`); return !isNaN(d) && localDate(d)===s; }
export const integer = (n,max=99999,min=1) => Number.isSafeInteger(n)&&n>=min&&n<=max;
export const text = (s,max=500) => typeof s==='string' && s.length<=max;
export const uuid = s => typeof s==='string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(s);
export const empty = () => ({profile:{name:'',reduceMotion:false,setupComplete:false},plan:{waterMl:null,proteinG:null,active:['water','protein'],slots:[],routines:[]},planHistory:[],products:[],movement:{settings:{sports:[],physioEnabled:false,mode:'diary'},exercises:[],templates:[],drafts:[],occurrences:[],proposal:null,series:[],favorites:[],weekProposal:null,weekPlan:null,weekPlanHistory:[]},days:{},inventoryEvents:[],commandIds:[]});
export const dayEmpty = () => ({entries:[],checked:[],intakes:[],rest:false});
export function entryValid(e) {
  assert(e && text(e.id,100) && e.id.length && ['water','protein','training','sport','physio'].includes(e.kind));
  assert(integer(e.amount,['water','protein'].includes(e.kind)?99999:1440));
  assert(e.time===null || /^([01]\d|2[0-3]):[0-5]\d$/.test(e.time)); assert(text(e.note));
  if(e.physio) for(const [k,v] of Object.entries(e.physio)) {
    assert(['sets','reps','leftBefore','rightBefore','leftAfter','rightAfter'].includes(k));
    assert(v===null || integer(v,['sets','reps'].includes(k)?99999:10,['sets','reps'].includes(k)?1:0));
  }
}
export function planAt(p,date) {
  const day=p.days[date]; return clone(day?.plan ?? freezePlan(p,date));
}
export function versionAt(p,date) { return [...(p.planHistory??[])].reverse().find(v=>v.effectiveFrom<=date)??p.planHistory?.[0]??{plan:p.plan,profile:p.profile}; }
export function quests(p,date) {
  const d=p.days[date]??dayEmpty(), plan=planAt(p,date), out={};
  for(const a of plan.active) {
    if(a==='water'||a==='protein') out[a]=d.entries.some(e=>e.kind===a);
    if(a==='movement') out[a]=d.rest||d.entries.some(e=>['training','sport','physio'].includes(e.kind));
    if(a==='supplement'||a==='evening') {
      const slots=(plan.slots??[]).filter(s=>s.area===a);
      const required=slots.filter(s=>s.required!==false);
      if(required.length) out[a]=required.every(s=>a==='supplement'?d.intakes.some(i=>i.slotId===s.id&&i.status!=='open')||d.checked.includes(s.id):d.checked.includes(s.id));
    }
  }
  return out;
}
export function totalXP(p) { return Object.keys(p.days).reduce((sum,date)=>sum+(p.days[date].xpEligible===false?0:Object.values(quests(p,date)).filter(Boolean).length*50),0); }
export function freezePlan(p,date) {
  const plan=clone(versionAt(p,date).plan), wd=(new Date(`${date}T12:00:00`).getDay()||7);
  plan.slots=plan.slots.filter(s=>s.weekdays.includes(wd)).map(s=>({...s,productName:p.products.find(x=>x.id===s.productId)?.name??s.productName??null,unit:p.products.find(x=>x.id===s.productId)?.unit??null}));
  for(const r of plan.routines??[]) if(r.weekdays.includes(wd)) for(const s of r.steps) plan.slots.push({...clone(s),id:s.id,area:'evening',label:s.title,productName:s.productName??p.products.find(x=>x.id===s.productId)?.name??null});
  return plan;
}
export function previousDate(date) { const d=new Date(`${date}T12:00:00`); d.setDate(d.getDate()-1); return localDate(d); }
export function achievements(p,today) {
  const dates=Object.keys(p.days).filter(d=>d<=today&&p.days[d].xpEligible!==false).sort();
  const active=d=>p.days[d]?.xpEligible!==false&&Object.values(quests(p,d)).some(Boolean);
  let streak=0, cursor=today, longest=0, run=0;
  const first=[p.planHistory?.[0]?.effectiveFrom,dates[0],today].filter(Boolean).sort()[0];
  while(cursor>=first) {
    const planned=Object.keys(quests(p,cursor)).length;
    if(active(cursor)) {streak++;} else if(planned&&cursor!==today) break;
    cursor=previousDate(cursor);
  }
  cursor=first;
  while(cursor<=today) {
    const planned=Object.keys(quests(p,cursor)).length;
    if(active(cursor)) run++; else if(planned)run=0;
    longest=Math.max(longest,run);
    const next=new Date(`${cursor}T12:00:00`);next.setDate(next.getDate()+1);cursor=localDate(next);
  }
  return {streak,badges:[...(longest>=7?['week']:[]),...(dates.filter(d=>p.days[d].entries.some(e=>e.kind==='physio')).length>=10?['physio10']:[]),...(dates.filter(d=>quests(p,d).evening).length>=7?['evening7']:[])]};
}
