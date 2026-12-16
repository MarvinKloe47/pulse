import bundled from './data/catalog-data.js';
import {clone,assert} from './model.js';
export {normalize} from './exercise-normalize.js';
const cacheKey='pulse-public-exercise-catalog-v1';
const keys=(value,allowed)=>assert(value&&typeof value==='object'&&Object.keys(value).every(k=>allowed.includes(k)));
const safeURL=s=>{try{const u=new URL(s);return ['http:','https:'].includes(u.protocol)&&!u.username&&!u.password&&s.length<=2000;}catch{return false;}};
export function validCatalog(data){
 keys(data,['schemaVersion','version','source','retrievedAt','entries']);
 assert(data?.schemaVersion===1&&typeof data.source==='string'&&typeof data.retrievedAt==='string'&&Number.isFinite(Date.parse(data.retrievedAt))&&typeof data.version==='string'&&data.version.length<=100&&Array.isArray(data.entries)&&data.entries.length>0&&data.entries.length<=20000);
 const ids=new Set();for(const e of data.entries){
  keys(e,['id','name','nameDe','nameEn','searchTerms','muscleGroup','secondaryMuscles','equipment','description','descriptionEn','images','metric','metricSource','translationStatus','source','licenses']);
  assert(typeof e.id==='string'&&/^(pulse|wger|free):/.test(e.id)&&e.id.length<=100&&!ids.has(e.id));ids.add(e.id);
  for(const field of ['name','nameDe','nameEn','muscleGroup','equipment','description','descriptionEn'])assert(typeof e[field]==='string'&&e[field].length<=12000);
  assert(['kgReps','reps','holdSec','durationSec','distanceTime'].includes(e.metric));
  assert(Array.isArray(e.searchTerms)&&e.searchTerms.every(s=>typeof s==='string'&&s.length<=1000));assert(Array.isArray(e.secondaryMuscles));
  keys(e.source,['provider','id','url','version']);assert(['pulse','wger','free'].includes(e.source.provider)&&safeURL(e.source.url)&&Array.isArray(e.licenses)&&e.licenses.length>0);
  for(const l of e.licenses){keys(l,['name','url','author','sourceUrl','modified']);assert(typeof l.name==='string'&&safeURL(l.url)&&typeof l.author==='string'&&safeURL(l.sourceUrl)&&typeof l.modified==='boolean');}
  assert(Array.isArray(e.images));for(const i of e.images){keys(i,['url','author','license','licenseUrl','sourceUrl']);assert(/^data\/images\/[a-f0-9]+\.(jpg|webp|png)$/.test(i.url)&&typeof i.license==='string'&&typeof i.author==='string'&&safeURL(i.licenseUrl)&&safeURL(i.sourceUrl));}
 }
 return data;
}
export async function createCatalog({cacheStorage,fetcher=globalThis.fetch}={}){
 if(cacheStorage===undefined){try{cacheStorage=globalThis.localStorage;}catch{cacheStorage=null;}}
 let data=validCatalog(clone(bundled)),cache='bundled',error=null,offline=globalThis.navigator?.onLine===false;
 try{const raw=cacheStorage?.getItem(cacheKey);if(raw){const cached=validCatalog(JSON.parse(raw));if(cached.version===bundled.version||Date.parse(cached.retrievedAt)>Date.parse(bundled.retrievedAt)){data=cached;cache='local';}}}catch{error='CACHE_INVALID';}
 function persist(){try{cacheStorage?.setItem(cacheKey,JSON.stringify(data));if(cacheStorage)cache='local';}catch{error='CACHE_FULL';}}
 persist();
 const index=()=>new Map(data.entries.map(e=>[e.id,e]));let byId=index();
 const publicCopy=e=>e?{...clone(e),images:e.images.map(i=>({...i,url:new URL(i.url,import.meta.url).href}))}:null;
 return {
  entries:()=>data.entries.map(publicCopy),get:id=>publicCopy(byId.get(id)),
  status:()=>({source:data.source,version:data.version,count:data.entries.length,cache,offline,...(error?{error}:{})}),
  async refresh(){try{
   const url=new URL('data/catalog.json',import.meta.url);
   const r=await fetcher(url.href,{credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store',signal:AbortSignal.timeout(10000)});if(!r.ok)throw new Error();
   const next=validCatalog(await r.json());data=clone(next);byId=index();error=null;offline=false;persist();return {ok:true};
  }catch{offline=true;error='NETWORK';return {ok:false,code:'NETWORK'};}}
 };
}
