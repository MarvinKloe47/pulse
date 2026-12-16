// IndexedDB read/write transactions serialize localStorage access across tabs,
// including HTTP LAN origins where Web Locks are unavailable (iPhone testing).
let database;
async function open() {
  if (!database) database = new Promise((resolve,reject)=>{
    const request=indexedDB.open('pulse-write-lock',1);
    request.onupgradeneeded=()=>request.result.createObjectStore('lock');
    request.onerror=()=>reject(Object.assign(new Error('Local lock unavailable'),{code:'STORAGE'}));
    request.onsuccess=()=>{request.result.onversionchange=()=>{request.result.close();database=null;};resolve(request.result);};
  });
  return database;
}
export async function localLock(fn) {
  if(globalThis.navigator?.locks)return navigator.locks.request('pulse2-write',fn);
  if(!globalThis.document)return fn(); // injected memory adapter in Node tests
  if(!globalThis.indexedDB)throw Object.assign(new Error('Local lock unavailable'),{code:'CONFIG'});
  const db=await open();
  return new Promise((resolve,reject)=>{
    const tx=db.transaction('lock','readwrite'), store=tx.objectStore('lock');
    let started=false,done=false,value,error;
    tx.oncomplete=()=>error?reject(error):resolve(value);
    tx.onabort=()=>reject(error??Object.assign(new Error('Local lock failed'),{code:'STORAGE'}));
    const pump=()=>{
      const request=store.get('pulse2');
      request.onsuccess=()=>{
        if(!started){started=true;Promise.resolve().then(fn).then(v=>{value=v;done=true;},e=>{error=e;done=true;});}
        if(!done)pump();
      };
    };
    pump();
  });
}
