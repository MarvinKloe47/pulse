import {normalize} from './exercise-normalize.js';
// Editorial movement groups. These identify movement variants, not clinical equivalence.
export const families=[
 {reason:'Brust · horizontale Armführung',ids:['pulse:9c65fa02cf2596fff811','pulse:2dbb024dcc94bba7f5cf','pulse:a0dffd0c6f8798812355']},
 {reason:'Brust · horizontales Drücken',ids:['pulse:c12ec85f652af0971fff','pulse:9c16e2e41dca3bce46ec','pulse:044e6f53fa1dc2e7a1ca']},
 {reason:'Schultern · seitliches Armheben',ids:['pulse:67f3b3b388427a6740ef','pulse:d3cc42d6d69d21ab4db5']},
 {reason:'Beine · Kniebeugung',ids:['pulse:db26774266750938f1b0','pulse:509e75c32f30bb6e4081']}
];
// Reviewed against 5b134f6:dist/ui/exercise-catalog.js. Ambiguous devices/variants omitted.
export const legacyIds={
 'cat-butterfly':['pulse:9c65fa02cf2596fff811','Maschine','kgReps'],
 'cat-bench-press':['pulse:c12ec85f652af0971fff','Langhantel','kgReps'],
 'cat-cable-fly':['pulse:a0dffd0c6f8798812355','Kabelzug','kgReps'],
 'cat-leg-press':['pulse:f5e65b91bb402b2c1777','Maschine','kgReps'],
 'cat-leg-extension':['pulse:0a1dc1ee729c1213a522','Maschine','kgReps'],
 'cat-lat-pulldown':['pulse:4d7f4d01105ac5ab1b0e','Kabelzug','kgReps'],
 'cat-seated-row':['pulse:eb528f39ed875578d5a6','Kabelzug','kgReps'],
 'cat-deadlift':['pulse:08d5476376b89722f3e4','Langhantel','kgReps'],
 'cat-romanian-deadlift':['pulse:e2ce2bc56f2880a2ab84','Langhantel','kgReps'],
 'cat-hip-thrust':['pulse:9ef164d5e65bf38e8417','Langhantel','kgReps'],
 'cat-calf-raise':['pulse:1994e2e8d30880933f25','Maschine','kgReps'],
 'cat-plank':['pulse:29f3c508089a284396cf','Körpergewicht','holdSec']
};
export function legacyTarget(id,own){const m=legacyIds[id];return m&&(!own||normalize(own.equipment)===normalize(m[1])&&own.metric===m[2])?m[0]:null;}
export function findAlternatives(source,entries,{equipment,metric,physio=false,limit=20}={}){
 if(physio)return {comparable:[],other:[],disabled:true};
 const canonical=legacyTarget(source.id,source)??source.id,family=families.find(f=>f.ids.includes(canonical)),comparable=[],other=[];
 for(const e of entries){if(e.id===source.id||e.id===canonical||e.archived||metric&&e.metric!==metric||equipment&&!normalize(e.equipment).includes(normalize(equipment)))continue;
  if(family?.ids.includes(e.id))comparable.push({exercise:e,reason:family.reason+' · '+e.equipment,relationship:'movement-variant'});
  else if(normalize(e.muscleGroup)===normalize(source.muscleGroup))other.push({exercise:e,reason:'Weitere '+source.muscleGroup+'übungen · keine zugesicherte Gleichwertigkeit',relationship:'same-muscle'});
 }
 const sort=(a,b)=>(a.exercise.metric!==source.metric)-(b.exercise.metric!==source.metric)||a.exercise.name.localeCompare(b.exercise.name,'de');
 return {comparable:comparable.sort(sort).slice(0,limit),other:other.sort(sort).slice(0,limit),disabled:false};
}
