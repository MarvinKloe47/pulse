import {assert,clone,empty,dayEmpty,validDate,localDate,freezePlan,integer,text} from './model.js';
import {validateState,noCredentials} from './validation.js';
const normalizedDate = s => {assert(/^\d{4}-\d{1,2}-\d{1,2}$/.test(s));const [y,m,d]=s.split('-');const out=`${y}-${m.padStart(2,'0')}-${d.padStart(2,'0')}`;assert(validDate(out));return out;};
export function migratePulse1(source,today) {
 noCredentials(source);assert(source&&Object.keys(source).every(k=>['goals','lists','days'].includes(k)));
 assert(Array.isArray(source.goals)&&source.goals.length===2&&source.goals.every(n=>integer(n,99999,0)));
 assert(Array.isArray(source.lists)&&source.lists.length===2&&source.lists.every(l=>Array.isArray(l)&&l.every(s=>text(s,100))));
 assert(source.days&&typeof source.days==='object'&&!Array.isArray(source.days));
 const p=empty();p.plan.waterMl=source.goals[0]||null;p.plan.proteinG=source.goals[1]||null;
 const slots=new Map();
 const slot=(area,name)=> {const key=`${area}:${name}`;if(!slots.has(key))slots.set(key,{id:`legacy-slot-${slots.size}`,area:area===0?'supplement':'evening',label:name,time:null,weekdays:[1,2,3,4,5,6,7],legacy:true});return slots.get(key);};
 source.lists.forEach((list,area)=>list.forEach(name=>p.plan.slots.push(clone(slot(area,name)))));
 if(source.lists[0].length)p.plan.active.push('supplement');if(source.lists[1].length)p.plan.active.push('evening');
 for(const [oldDate,oldDay] of Object.entries(source.days)) {
  const date=normalizedDate(oldDate);assert(!p.days[date]);
  assert(oldDay&&Array.isArray(oldDay.log)&&Array.isArray(oldDay.done)&&oldDay.done.length===2&&oldDay.done.every(l=>Array.isArray(l)&&l.every(s=>text(s,100))));
  const d={...dayEmpty(),imported:true,xpEligible:date===today,profile:clone(p.profile),plan:freezePlan(p,date),planUnknown:date!==today};
  oldDay.log.forEach((e,i)=> {
   assert(e&&[0,1,2].includes(e.i)&&text(e.t)&&integer(e.n,e.i===2?1440:99999));
   let kind=['water','protein','sport'][e.i], note=e.t;
   if(e.i===2) {const match=/^(Training|Sport|Physio)(?:\s*·\s*|\s*:\s*|\s+|$)(.*)$/.exec(e.t);if(match){kind={Training:'training',Sport:'sport',Physio:'physio'}[match[1]];note=match[2];}}
   d.entries.push({id:`legacy-${date}-${i}`,kind,amount:e.n,time:e.time??null,note});
  });
  oldDay.done.forEach((list,area)=>list.forEach(name=> {const s=slot(area,name);if(!d.plan.slots.some(x=>x.id===s.id))d.plan.slots.push(clone(s));if(!d.checked.includes(s.id))d.checked.push(s.id);}));
  if(d.entries.some(e=>['training','sport','physio'].includes(e.kind)))d.plan.active.push('movement');
  p.days[date]=d;
 }
 return validateState(p);
}
export function parseImport(json,today) {
 assert(typeof json==='string'&&json.length<=10_000_000);
 const source=JSON.parse(json);noCredentials(source);
 let payload,type;
 if(source?.format==='pulse') {
  assert(Object.keys(source).every(k=>['format','schemaVersion','payload'].includes(k))&&source.schemaVersion===1);
  payload=validateState(clone(source.payload));type='pulse';
 }else {payload=migratePulse1(source,today);type='pulse1';}
 assert(Object.keys(payload.days).every(d=>d<=today));
 return {payload,type,days:Object.keys(payload.days).length,entries:Object.values(payload.days).reduce((n,d)=>n+d.entries.length,0)};
}
