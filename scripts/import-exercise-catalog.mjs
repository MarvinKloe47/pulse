// Public catalog only. This module never imports the user store, auth or config.
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
const root=new URL('../',import.meta.url),out=new URL('dist/core/data/',root),scratch=new URL('.pulse-runtime/',root);
await mkdir(out,{recursive:true});await mkdir(new URL('images/',out),{recursive:true});await mkdir(scratch,{recursive:true});
const sha=s=>createHash('sha256').update(s).digest('hex');
const text=s=>String(s??'').replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/gi,'').replace(/<\/(?:p|li|ol|ul|h\d)>/gi,'\n').replace(/<[^>]*>/g,'').replace(/&nbsp;/g,' ').replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&#(?:x([0-9a-f]+)|(\d+));/gi,(_,h,n)=>String.fromCodePoint(Math.min(0x10ffff,parseInt(h??n,h?16:10)))).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,'').trim().slice(0,12000);
const source=execFileSync('git',['show','2b93cda1934f2d6b36a09c0c523e33226aac7755:dist/ui/views-movement.js'],{encoding:'utf8'});
const enNames=`Pec Deck|Barbell Bench Press|Dumbbell Bench Press|Incline Dumbbell Bench Press|Incline Barbell Bench Press|Chest Press|Dumbbell Fly|Cable Fly|Push-up|Dip|Leg Press|Leg Extension|Seated Leg Curl|Lying Leg Curl|Barbell Back Squat|Bodyweight Squat|Hack Squat|Front Squat|Goblet Squat|Bulgarian Split Squat|Dumbbell Lunge|Barbell Hip Thrust|Romanian Deadlift|Calf Raise|Hip Abduction|Hip Adduction|Lat Pulldown|Close-grip Lat Pulldown|Pull-up|Seated Cable Row|Machine Row|Bent-over Barbell Row|One-arm Dumbbell Row|T-bar Row|Deadlift|Back Extension|Cable Pullover|Machine Shoulder Press|Dumbbell Shoulder Press|Military Press|Dumbbell Lateral Raise|Cable Lateral Raise|Front Raise|Reverse Pec Deck|Face Pull|Dumbbell Shrug|Dumbbell Biceps Curl|EZ-bar Curl|Hammer Curl|Preacher Curl|Triceps Pushdown|Overhead Cable Triceps Extension|French Press|Triceps Kickback|Plank|Side Plank|Crunch|Hanging Leg Raise|Ab Crunch Machine|Cable Crunch|Russian Twist|Sit-up`.split('|');
const seed=[];
for(const m of source.matchAll(/group\('([^']+)',\s*`([^`]+)`\);/g))for(const line of m[2].trim().split('\n')){
 const [name,equipment,aliases,metric='kgReps']=line.trim().split('|'),nameEn=enNames[seed.length];
 const url='https://github.com/MarvinKloe47/pulse/blob/2b93cda1934f2d6b36a09c0c523e33226aac7755/dist/ui/views-movement.js';
 seed.push({id:'pulse:'+sha([name,equipment,metric].join('|')).slice(0,20),name,nameDe:name,nameEn,searchTerms:[name,nameEn,aliases,m[1],equipment],muscleGroup:m[1],secondaryMuscles:[],equipment,description:'',descriptionEn:'',images:[],metric,metricSource:'preset',translationStatus:'native',source:{provider:'pulse',id:String(seed.length),url,version:'2b93cda1934f2d6b36a09c0c523e33226aac7755'},licenses:[{name:'Project-owned starter catalog',url,author:'Pulse contributors',sourceUrl:url,modified:true}]});
}
if(seed.length!==62||enNames.length!==62)throw new Error('Starter catalog count changed');
async function get(url){const u=new URL(url);if(u.origin!=='https://wger.de')throw new Error('Unexpected public API origin');const r=await fetch(u,{credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(20000)});if(!r.ok)throw new Error('Catalog HTTP '+r.status);return r.json();}
let rows,licenses;
if(process.argv.includes('--offline')){rows=JSON.parse(await readFile(new URL('wger-raw.json',scratch),'utf8'));licenses=JSON.parse(await readFile(new URL('wger-licenses.json',scratch),'utf8'));}
else{
 rows=[];let next='https://wger.de/api/v2/exerciseinfo/?limit=100';for(let i=0;next&&i<20;i++){const page=await get(next);rows.push(...page.results);next=page.next;}if(next)throw new Error('Unexpected pagination size');
 licenses=(await get('https://wger.de/api/v2/license/?limit=100')).results;
 await writeFile(new URL('wger-raw.json',scratch),JSON.stringify(rows));await writeFile(new URL('wger-licenses.json',scratch),JSON.stringify(licenses));
}
const version=sha(JSON.stringify({rows,seed,normalization:2})),licenseMap=new Map(licenses.map(l=>[l.id,l]));
const allowed=new Set([1,2,3,4]),groups={Arms:'Arme',Legs:'Beine',Abs:'Bauch',Back:'Rücken',Shoulders:'Schultern',Chest:'Brust',Calves:'Waden',Cardio:'Ausdauer'};
const equipmentNames={'Barbell':'Langhantel','Dumbbell':'Kurzhantel','Bench':'Bank','Incline bench':'Schrägbank','Kettlebell':'Kettlebell','none (bodyweight exercise)':'Körpergewicht','Pull-up bar':'Klimmzugstange','Gym mat':'Matte','Swiss Ball':'Gymnastikball','SZ-Bar':'SZ-Stange'};
const muscles={Abs:'Bauch',Biceps:'Bizeps',Triceps:'Trizeps',Quads:'Quadrizeps',Hamstrings:'Beinbeuger',Glutes:'Gesäß',Calves:'Waden',Lats:'Latissimus',Shoulders:'Schultern',Chest:'Brust','Lower back':'Unterer Rücken','Upper back':'Oberer Rücken',Forearms:'Unterarme',Trapezius:'Trapezmuskel'};
const anatomical={Trapezius:'Trapezmuskel','Obliquus externus abdominis':'Seitliche Bauchmuskeln','Serratus anterior':'Vorderer Sägemuskel',Soleus:'Schollenmuskel',Brachialis:'Oberarmmuskel'};
const muscleName=m=>muscles[m.name_en]||anatomical[m.name]||m.name_en||m.name;
const entries=[...seed];let imageCount=0,omittedLicense=0,omittedDescription=0;
function licenseFor(id,author,url){const l=licenseMap.get(id);if(!l||!allowed.has(id)||(id!==3&&!author))return null;return {name:l.short_name,url:l.url,author:author??'',sourceUrl:url,modified:true};}
for(const row of rows){
 const de=row.translations.find(t=>t.language===1),en=row.translations.find(t=>t.language===2);if(!de||!en)continue;
 const url=`https://wger.de/api/v2/exerciseinfo/${row.id}/`,deLicense=licenseFor(de.license,de.license_author||de.author_history?.join(', '),url),enLicense=licenseFor(en.license,en.license_author||en.author_history?.join(', '),url);
 if(!deLicense||!enLicense){omittedLicense++;continue;}const description=text(de.description);if(!description){omittedDescription++;continue;}
 const equipment=row.equipment.map(e=>equipmentNames[e.name]??e.name).join(' / ')||'Körpergewicht';
 const category=groups[row.category.name]??row.category.name;
 const name=text(de.name),nameEn=text(en.name),aliases=[...de.aliases,...en.aliases].map(a=>text(a.alias));
 const metric=/plank|stütz|halten|dehn|stretch/i.test(name+' '+nameEn)?'holdSec':category==='Ausdauer'?'durationSec':equipment==='Körpergewicht'||equipment==='Matte'?'reps':'kgReps';
 const images=[];
 for(const image of row.images){
  if(imageCount>=24||process.argv.includes('--no-images'))break;
  const license=licenseFor(image.license,image.license_author||image.author_history?.join(', '),image.image);if(!license||image.is_ai_generated)continue;
  const u=new URL(image.image);if(u.origin!=='https://wger.de'||!u.pathname.startsWith('/media/exercise-images/'))continue;
  const filename=sha(image.image).slice(0,24);let bytes;
  if(process.argv.includes('--offline')){
   for(const ext of ['jpg','png','webp']){try{bytes=await readFile(new URL(`images/${filename}.${ext}`,out));break;}catch{}}
   if(!bytes)continue;
  }else{
   const response=await fetch(u,{credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(15000)});if(!response.ok)continue;
   bytes=Buffer.from(await response.arrayBuffer());
  }
  if(bytes.length>2000000)continue;
  const extension=bytes.subarray(0,3).equals(Buffer.from([255,216,255]))?'jpg':bytes.subarray(1,4).toString()==='PNG'?'png':bytes.subarray(0,4).toString()==='RIFF'&&bytes.subarray(8,12).toString()==='WEBP'?'webp':null;if(!extension)continue;
  await writeFile(new URL(`images/${filename}.${extension}`,out),bytes);images.push({url:`data/images/${filename}.${extension}`,author:license.author,license:license.name,licenseUrl:license.url,sourceUrl:image.image});imageCount++;
  break;
 }
 entries.push({id:'wger:'+row.uuid,name,nameDe:name,nameEn,searchTerms:[...new Set([name,nameEn,...aliases,category,equipment,...row.muscles.map(muscleName),...row.muscles.map(m=>m.name_en)].filter(Boolean))],muscleGroup:category,secondaryMuscles:[...new Set(row.muscles_secondary.map(muscleName).filter(Boolean))],equipment,description,descriptionEn:text(en.description),images,metric,metricSource:'inferred-editable',translationStatus:'native',source:{provider:'wger',id:String(row.id),url,version},licenses:[deLicense,enLicense]});
}
if(new Set(entries.map(e=>e.id)).size!==entries.length)throw new Error('Duplicate catalog ID');
const bundle={schemaVersion:1,version,source:'pulse-2b93cda+wger',retrievedAt:new Date().toISOString(),entries};
const serialized=JSON.stringify(bundle);await writeFile(new URL('catalog.json',out),serialized+'\n');await writeFile(new URL('catalog-data.js',out),'// Generated licensed catalog data; see LICENSE-wger.md and per-entry attribution.\nexport default '+serialized+';\n');
await writeFile(new URL('catalog-manifest.json',out),JSON.stringify({schemaVersion:1,version,normalizedSha256:sha(serialized),sourceRows:rows.length,pulseEntries:seed.length,entries:entries.length,images:imageCount,omittedLicense,omittedDescription,upstream:'https://wger.de/api/v2/exerciseinfo/',retrievedAt:bundle.retrievedAt},null,2)+'\n');
console.log(JSON.stringify({entries:entries.length,images:imageCount,omittedLicense,omittedDescription,version}));
