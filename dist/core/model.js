export const clone = x => structuredClone(x);
export const fail = code => { throw Object.assign(new Error(code),{code}); };
export const assert = (test,code='INVALID') => { if (!test) fail(code); };
export const localDate = (d=new Date()) => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
export function validDate(s) { if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false; const d=new Date(`${s}T12:00:00`); return !isNaN(d) && localDate(d)===s; }
export const integer = (n,max=99999,min=1) => Number.isSafeInteger(n)&&n>=min&&n<=max;
export const text = (s,max=500) => typeof s==='string' && s.length<=max;
export const uuid = s => typeof s==='string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(s);
export const empty = () => ({profile:{name:'',reduceMotion:false},plan:{waterMl:null,proteinG:null,active:['water','protein'],slots:[],routines:[]},products:[],movement:{settings:{sports:[],physioEnabled:false,mode:'diary'},exercises:[],templates:[],drafts:[],occurrences:[],proposal:null,series:[]},days:{},inventoryEvents:[],commandIds:[]});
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
  const day=p.days[date]; return clone(day?.plan ?? p.plan);
}
export function quests(p,date) {
  const d=p.days[date]??dayEmpty(), plan=planAt(p,date), out={};
  for(const a of plan.active) {
    if(a==='water'||a==='protein') out[a]=d.entries.some(e=>e.kind===a);
    if(a==='movement') out[a]=d.rest||d.entries.some(e=>['training','sport','physio'].includes(e.kind));
    if(a==='supplement'||a==='evening') {
      const slots=(plan.slots??[]).filter(s=>s.area===a);
      if(slots.length) out[a]=slots.filter(s=>s.required!==false).every(s=>a==='supplement'?d.intakes.some(i=>i.slotId===s.id&&i.status!=='open')||d.checked.includes(s.id):d.checked.includes(s.id));
    }
  }
  return out;
}
export function totalXP(p) { return Object.keys(p.days).reduce((sum,date)=>sum+(p.days[date].xpEligible===false?0:Object.values(quests(p,date)).filter(Boolean).length*50),0); }
export function freezePlan(p,date) {
  const plan=clone(p.plan), wd=(new Date(`${date}T12:00:00`).getDay()||7);
  plan.slots=plan.slots.filter(s=>s.weekdays.includes(wd)).map(s=>({...s,productName:p.products.find(x=>x.id===s.productId)?.name??s.productName??null,unit:p.products.find(x=>x.id===s.productId)?.unit??null}));
  for(const r of plan.routines??[]) if(r.weekdays.includes(wd)) for(const s of r.steps) plan.slots.push({...clone(s),id:s.id,area:'evening',label:s.title,productName:s.productName??p.products.find(x=>x.id===s.productId)?.name??null});
  return plan;
}
export function validateState(p) {
  assert(p && typeof p==='object' && p.profile && p.plan && p.days && Array.isArray(p.commandIds));
  assert(text(p.profile.name,100)&&typeof p.profile.reduceMotion==='boolean');
  assert(Array.isArray(p.plan.active)&&p.plan.active.every(a=>['water','protein','supplement','movement','evening'].includes(a)));
  for(const k of ['waterMl','proteinG']) assert(p.plan[k]===null||integer(p.plan[k]));
  for(const [date,d] of Object.entries(p.days)) { assert(validDate(date)); assert(Array.isArray(d.entries)&&Array.isArray(d.checked)); d.intakes??=[]; for(const e of d.entries) entryValid(e); assert(new Set(d.entries.map(e=>e.id)).size===d.entries.length); }
  p.products??=[]; p.inventoryEvents??=[]; p.plan.routines??=[];
  p.movement??=empty().movement;
  return p;
}
