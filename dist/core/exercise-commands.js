import {assert,clone,validDate,integer} from './model.js';
import {exerciseValid,weekItemsValid,id} from './validation.js';
import {proposal,fingerprint,untilBefore} from './exercise-planner.js';
const upsert=(arr,e)=>{const index=arr.findIndex(x=>x.id===e.id);if(index<0)arr.push(clone(e));else arr[index]=clone(e);};
export function applyExerciseCommand(p,c,{today,now}){
 const v=c.payload??{},m=p.movement;
 switch(c.type){
 case 'SESSION_REPLACE_OPEN':{
  const s=m.drafts.find(s=>s.id===v.sessionId&&s.date===c.date);assert(s);
  const index=s.blocks.findIndex(b=>b.id===v.blockId);assert(index>=0);const original=s.blocks[index],open=original.sets.filter(x=>!x.done);
  assert(open.length>0&&id(v.newBlockId)&&!s.blocks.some(b=>b.id===v.newBlockId));exerciseValid(v.exercise);assert(!v.exercise.archived&&v.exercise.id!==original.exerciseId);
  assert(v.confirmDiscardValues===true||!open.some(x=>['kg','reps','seconds','metres'].some(k=>x[k]!=null)));
  const replacement={id:v.newBlockId,exerciseId:v.exercise.id,exercise:clone(v.exercise),side:original.side??null,equipmentConfig:v.exercise.equipment,sets:open.map((set,i)=>({id:`${v.newBlockId}-s${i}`,kind:set.kind,done:false,kg:null,reps:null,seconds:null,metres:null}))};
  const done=original.sets.filter(x=>x.done);upsert(m.exercises,v.exercise);
  if(done.length){original.sets=done;s.blocks.splice(index+1,0,replacement);}else s.blocks.splice(index,1,replacement);
  break;
 }
 case 'EXERCISE_FAVORITE':
  assert(id(v.exerciseId)&&typeof v.favorite==='boolean');m.favorites=m.favorites.filter(x=>x!==v.exerciseId);if(v.favorite)m.favorites.push(v.exerciseId);break;
 case 'SESSION_ADD_EXERCISES':{
  const s=m.drafts.find(s=>s.id===v.sessionId&&s.date===c.date);assert(s);
  assert(Array.isArray(v.exercises)&&v.exercises.length>0&&v.exercises.length<=100&&v.exercises.every(x=>x&&typeof x==='object')&&new Set(v.exercises.map(x=>x.id)).size===v.exercises.length);
  assert(Array.isArray(v.blockIds)&&v.blockIds.length===v.exercises.length);
  for(const [index,e] of v.exercises.entries()){
   exerciseValid(e);assert(!e.archived);assert(id(v.blockIds[index])&&!s.blocks.some(b=>b.id===v.blockIds[index]));
   upsert(m.exercises,e);s.blocks.push({id:v.blockIds[index],exerciseId:e.id,exercise:clone(e),side:null,equipmentConfig:e.equipment,sets:[{id:v.blockIds[index]+'-set',kind:'work',done:false,kg:null,reps:null,seconds:null,metres:null}]});
  }break;
 }
 case 'REST_TIMER':{
  const s=m.drafts.find(s=>s.id===v.sessionId&&s.date===c.date);assert(s);
  if(v.seconds===null)s.restTimer=null;
  else{assert(integer(v.seconds,3600));s.restTimer={id:c.id,seconds:v.seconds,startedAt:now.toISOString(),endsAt:new Date(now.getTime()+v.seconds*1000).toISOString()};}break;
 }
 case 'WEEK_PROPOSAL_BUILD':{
  assert(c.date===today&&id(v.proposalId));const next=proposal(p,today,{id:v.proposalId,revision:c.revision,now,sourceDates:v.sourceDates});assert(next);m.weekProposal=next;break;
 }
 case 'WEEK_PROPOSAL_EDIT':{
  assert(c.date===today&&m.weekProposal?.id===v.proposalId,'CONFLICT');assert(fingerprint(p,m.weekProposal.sourceDates)===m.weekProposal.sourceFingerprint,'CONFLICT');weekItemsValid(v.items,m);m.weekProposal.items=clone(v.items);break;
 }
 case 'WEEK_PLAN_ACTIVATE':{
  assert(c.date===today&&m.weekProposal?.id===v.proposalId,'CONFLICT');
  assert(fingerprint(p,m.weekProposal.sourceDates)===m.weekProposal.sourceFingerprint,'CONFLICT');
  assert(validDate(v.effectiveFrom));assert(v.effectiveFrom>=today,'FUTURE');assert(id(v.planId));assert(Array.isArray(v.items));weekItemsValid(v.items,m);
  const items=clone(v.items.filter(i=>i.selected));assert(items.length>0);assert(!m.weekPlan||v.replaceConfirmed===true,'CONFLICT');
  const seen=new Set(),byDay=new Map();
  for(const item of items){
   delete item.disabledFrom;
   if(item.physio)assert(m.settings.physioEnabled&&item.physioApproved===true);
   else if(item.kind==='session')assert(m.settings.sports.some(s=>s.id===item.sportId));
   else assert(m.settings.sports.length>0||m.settings.physioEnabled);
   const day=byDay.get(item.weekday)??[];assert(!day.some(x=>x.kind==='rest'||item.kind==='rest'||x.time!==null&&x.time===item.time),'CONFLICT');day.push(item);byDay.set(item.weekday,day);
   const key=JSON.stringify([item.weekday,item.kind,item.physio,item.sportId,item.title,item.time,item.blocks.map(b=>[b.exerciseId,b.equipmentConfig??b.exercise.equipment])]);assert(!seen.has(key),'CONFLICT');seen.add(key);
  }
  if(m.weekPlan)m.weekPlanHistory.push({...clone(m.weekPlan),validUntil:untilBefore(v.effectiveFrom)});
  m.weekPlan={id:v.planId,sourceProposalId:v.proposalId,effectiveFrom:v.effectiveFrom,validUntil:null,items,createdAt:now.toISOString()};break;
 }
 default:return false;
 }
 return true;
}
