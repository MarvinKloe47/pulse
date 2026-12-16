const copy = x => structuredClone(x);
export function memoryStorage() {
  const data = new Map();
  return {getItem: k => data.get(k) ?? null, setItem: (k,v) => data.set(k,String(v)), removeItem: k => data.delete(k)};
}
export function localAdapter(storage = globalThis.localStorage) {
  if (!storage) throw Object.assign(new Error('Local storage unavailable'), {code:'CONFIG'});
  return {
    storage,
    async load() { const raw = storage.getItem('pulse2'); return raw === null ? null : JSON.parse(raw); },
    async insert(row) { if (storage.getItem('pulse2') !== null) return null; storage.setItem('pulse2',JSON.stringify(row)); return this.load(); },
    async save(row, revision) {
      // Web Locks in the store serialize compare/write across browser tabs.
      const current = storage.getItem('pulse2'), old=current===null?null:JSON.parse(current);
      if (!old || old.revision !== revision) return null;
      storage.setItem('pulse2', JSON.stringify(row));
      const check = JSON.parse(storage.getItem('pulse2'));
      if (JSON.stringify(check) !== JSON.stringify(row)) throw Object.assign(new Error('Readback failed'), {code:'STORAGE'});
      return check;
    },
    async clearLegacy() { for (const k of ['pulse1','pulse2-backup']) storage.removeItem(k); },
    async backup(row) { storage.setItem('pulse2-backup',JSON.stringify(row)); }
  };
}
export async function supabaseAdapter(config, injectedClient) {
  let validURL=false;
  try {const url=new URL(config?.url);validURL=url.protocol==='https:'&&url.pathname==='/'&&!url.search&&!url.hash&&!url.username&&!url.password;}catch{}
  if (!config || Object.keys(config).some(k => !['url','publishableKey'].includes(k)) ||
      !validURL || !/^sb_publishable_/.test(config.publishableKey ?? ''))
    throw Object.assign(new Error('Expected URL and publishable key'), {code:'CONFIG'});
  const client = injectedClient ?? (await import('./vendor/supabase.js')).createClient(config.url,config.publishableKey,
    {auth:{persistSession:false,autoRefreshToken:true,detectSessionInUrl:false}});
  const unwrap = ({data,error}) => { if (error) throw Object.assign(new Error('Backend request failed'), {code: error.code === 'email_not_confirmed' ? 'EMAIL_UNCONFIRMED' : error.code === '42501' ? 'FORBIDDEN' : error.status === 401 || error.status === 400 && /credentials|password|login/i.test(error.message??'') ? 'AUTH' : error.code?.startsWith('23') ? 'INVALID' : 'NETWORK'}); return data; };
  return {
    client,
    async load(uid) { return unwrap(await client.from('pulse_state').select('*').eq('user_id',uid).maybeSingle()); },
    async insert(row) { const result = await client.from('pulse_state').insert(row).select().maybeSingle(); if (result.error?.code === '23505') return null; return unwrap(result); },
    async save(row,revision) { return unwrap(await client.from('pulse_state').update({payload:copy(row.payload),schema_version:1,revision:revision+1}).eq('user_id',row.user_id).eq('revision',revision).select().maybeSingle()); },
    async remove(uid,revision) { return unwrap(await client.from('pulse_state').delete().eq('user_id',uid).eq('revision',revision).select().maybeSingle()); },
    async session() { return unwrap(await client.auth.getSession())?.session; },
    async signIn(email,password) { return unwrap(await client.auth.signInWithPassword({email,password}))?.session; },
    async signOut() { unwrap(await client.auth.signOut({scope:'local'})); }
  };
}
