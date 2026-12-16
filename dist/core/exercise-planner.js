import {clone,localDate,previousDate} from './model.js';
const movementKinds=['training','sport','physio'];
export function recordedDates(p,today){return Object.keys(p.days).filter(d=>d<=today&&p.days[d].xpEligible!==false&&(p.days[d].rest||p.days[d].entries.some(e=>movementKinds.includes(e.kind)))).sort();}
export function fingerprint(p,dates){
 const input=JSON.stringify(dates.map(date=>({date,rest:p.days[date]?.rest,entries:p.days[date]?.entries.filter(e=>movementKinds.includes(e.kind))})));
 // Change token, not an authentication mechanism; CAS still protects writes.
 return [2166136261,3339675911,2654435761,2246822507].map(seed=>{let h=seed;for(let i=0;i<input.length;i++){h^=input.charCodeAt(i);h=Math.imul(h,16777619);}return (h>>>0).toString(16).padStart(8,'0');}).join('');
}
export function proposal(p,today,{id,revision,now,sourceDates:manual}){
 const dates=recordedDates(p,today);if(manual){if(!Array.isArray(manual)||manual.length<1||manual.length>7||new Set(manual).size!==manual.length||!manual.every(d=>dates.includes(d)))return null;}else if(dates.length<7)return null;const sourceDates=manual?[...manual].sort():dates.slice(-7),items=[];
 for(const date of sourceDates){const day=p.days[date],weekday=new Date(`${date}T12:00:00`).getDay()||7;
  if(day.rest)items.push({id:`${id}-rest-${date}`,sourceDate:date,sourceId:`rest-${date}`,weekday,title:'Ruhetag',kind:'rest',sportId:null,physio:false,selected:true,physioApproved:false,blocks:[],time:null});
  for(const entry of day.entries.filter(e=>movementKinds.includes(e.kind))){const s=entry.session,title=(s?.title||entry.note||'').trim().slice(0,100);if(!title)continue;
   const physio=entry.kind==='physio',sportId=physio?null:s?.sportId??p.movement.settings.sports[0]?.id??null;
   items.push({id:`${id}-${items.length}`,sourceDate:date,sourceId:entry.id,weekday,title,kind:'session',sportId,physio,selected:!physio&&s?.type!=='match'&&sportId!==null,physioApproved:false,time:entry.time??null,blocks:(s?.blocks??[]).map(({sets,...block})=>({...clone(block),setCount:Math.max(1,Math.min(100,sets.length))}))});
  }
 }
 return {id,sourceRevision:revision,sourceFingerprint:fingerprint(p,sourceDates),sourceDates,items,createdAt:now.toISOString()};
}
export function occurrences(p,anchor,today){
 const start=new Date(`${anchor}T12:00:00`);start.setDate(start.getDate()-(start.getDay()||7)+1);const output=[];
 for(let i=0;i<7;i++){const day=new Date(start);day.setDate(day.getDate()+i);const date=localDate(day);
  const plan=[...(p.movement.weekPlanHistory??[]),p.movement.weekPlan].filter(Boolean).reverse().find(x=>x.effectiveFrom<=date&&(!x.validUntil||date<=x.validUntil));if(!plan)continue;
  for(const item of plan.items){if(item.weekday!==(day.getDay()||7)||item.disabledFrom&&date>=item.disabledFrom)continue;
   if(date>=today&&(item.physio?!p.movement.settings.physioEnabled:item.kind==='rest'?!p.movement.settings.sports.length&&!p.movement.settings.physioEnabled:!p.movement.settings.sports.some(s=>s.id===item.sportId)))continue;
   output.push({...clone(item),occurrenceId:`${plan.id}:${item.id}:${date}`,date,plannedOnly:date>today,status:'planned'});
  }
 }
 return output;
}
export const untilBefore=previousDate;
