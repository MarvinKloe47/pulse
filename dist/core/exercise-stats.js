import {clone} from './model.js';
import {normalize} from './exercise-normalize.js';
export function completed(payload){
 return Object.entries(payload?.days??{}).sort(([a],[b])=>b.localeCompare(a)).flatMap(([date,day])=>day.entries.filter(e=>e.session).slice().reverse().map(e=>({date,entry:e,session:e.session})));
}
export const device=b=>b.equipmentConfig??b.exercise.equipment;
export function matchingBlocks(payload,exerciseId,{equipment,metric,side,beforeDate,excludeSessionId}={}){
 return completed(payload).filter(x=>(!beforeDate||x.date<=beforeDate)&&x.session.id!==excludeSessionId).flatMap(x=>x.session.blocks.filter(b=>b.exerciseId===exerciseId&&(!metric||b.exercise.metric===metric)&&(equipment===undefined||normalize(device(b))===normalize(equipment))&&(side===undefined||(b.side??null)===side)).map(block=>({...x,block})));
}
const milli=kg=>{const [a,b='']=kg.split('.');return BigInt(a)*1000n+BigInt(b.padEnd(3,'0'));};
export const decimal=n=>{const whole=n/1000n,rest=(n%1000n).toString().padStart(3,'0').replace(/0+$/,'');return whole.toString()+(rest?'.'+rest:'');};
export function lastValues(payload,id,options){
 const record=matchingBlocks(payload,id,options).find(x=>x.block.sets.some(s=>s.done));
 return record?{date:record.date,sessionId:record.session.id,sets:clone(record.block.sets.filter(s=>s.done))}:null;
}
export function personalBests(payload,id,options){
 const best={maxWeightKg:null,maxReps:null,maxSeconds:null,maxMetres:null,maxSetVolumeKgReps:null,fastestPaceSecondsPerKm:null};let weight=null,volume=null;
 for(const {block} of matchingBlocks(payload,id,options))for(const s of block.sets.filter(s=>s.done&&s.kind==='work')){
  if(s.kg!=null){const n=milli(s.kg);if(weight===null||n>weight){weight=n;best.maxWeightKg=decimal(n);}}
  for(const [field,key] of [['reps','maxReps'],['seconds','maxSeconds'],['metres','maxMetres']])if(s[field]!=null)best[key]=Math.max(best[key]??0,s[field]);
  if(block.exercise.metric==='kgReps'&&s.kg!=null&&s.reps!=null){const n=milli(s.kg)*BigInt(s.reps);if(volume===null||n>volume){volume=n;best.maxSetVolumeKgReps=decimal(n);}}
  if(block.exercise.metric==='distanceTime'&&s.metres>0&&s.seconds>0){const pace=s.seconds/s.metres*1000;best.fastestPaceSecondsPerKm=Math.min(best.fastestPaceSecondsPerKm??Infinity,pace);}
 }
 return best;
}
export function volume(payload,{sessionId,date,exerciseId,equipment}={}){
 let total=0n,hasWeight=false,workSets=0,reps=0;
 for(const r of completed(payload)){
  if(sessionId&&r.session.id!==sessionId||date&&r.date!==date)continue;
  for(const b of r.session.blocks){if(exerciseId&&b.exerciseId!==exerciseId||equipment!==undefined&&normalize(device(b))!==normalize(equipment))continue;
   for(const s of b.sets.filter(s=>s.done&&s.kind==='work')){workSets++;reps+=s.reps??0;if(b.exercise.metric==='kgReps'&&s.kg!=null&&s.reps!=null){hasWeight=true;total+=milli(s.kg)*BigInt(s.reps);}}
  }
 }
 return {volumeKgReps:hasWeight?decimal(total):null,workSets,reps};
}
