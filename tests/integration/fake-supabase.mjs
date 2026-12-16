// Test double for the SDK boundary, NOT an RLS substitute.
export function fakeBackend() {
 const rows=new Map(),calls=[];let failure=null,gate=null;
 const backend={rows,calls,fail(op,{after=false,code='503',status=503}={}){failure={op,after,code,status};},holdNextRead(){let release;const promise=new Promise(r=>release=r);gate={promise};return release;},client(initial=null){
  let user=initial;
  const callbacks=new Set();
  return {
   auth:{
    async getSession(){return {data:{session:user?{user}:null},error:null};},
    async signInWithPassword({email,password}){if(password!=='test-password')return {data:null,error:{status:400,message:'Invalid login credentials'}};user={id:email.startsWith('a')?'a':'b',email};return {data:{session:{user}},error:null};},
    async signOut(){user=null;for(const cb of callbacks)cb('SIGNED_OUT',null);return {error:null};},
    onAuthStateChange(fn){callbacks.add(fn);return {data:{subscription:{unsubscribe:()=>callbacks.delete(fn)}}};},stopAutoRefresh(){}
   },
   from(table){
    let op='read',input,filters=[];
    const builder={
     select(){return builder;},eq(k,v){filters.push([k,v]);return builder;},
     insert(v){op='insert';input=structuredClone(v);return builder;},
     update(v){op='update';input=structuredClone(v);return builder;},
     delete(){op='delete';return builder;},
     async maybeSingle(){
      const currentUser=user?.id;calls.push({op,user:currentUser,filters:structuredClone(filters),table});
      if(op==='read'&&gate){const held=gate;gate=null;await held.promise;}
      const error=failure?.op===op?failure:null;if(error)failure=null;
      if(error&&!error.after)return {data:null,error};
      if(!currentUser)return {data:null,error:{code:'42501'}};
      let data=null;
      if(op==='insert') {
       if(input.user_id!==currentUser)return {data:null,error:{code:'42501'}};
       if(rows.has(currentUser))return {data:null,error:{code:'23505'}};
       rows.set(currentUser,input);data=input;
      }else {
       const existing=rows.get(currentUser);
       if(existing&&filters.every(([k,v])=>existing[k]===v)) {
        if(op==='read')data=existing;
        else if(op==='delete'){data=existing;rows.delete(currentUser);}
        else {data={...existing,...input};rows.set(currentUser,data);backend.afterUpdate?.(data);}
       }
      }
      // JSONB/REST need not preserve key order.
      if(error)return {data:null,error};
      return {data: data?JSON.parse(JSON.stringify(data)):null,error:null};
     }
    };return builder;
   }
  };
 }};
 return backend;
}
