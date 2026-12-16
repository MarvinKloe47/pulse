import {createStore} from './core/store.js';
import {createExerciseEngine} from './core/exercise-engine.js';
import {mount} from './ui/app.js';
const root=document.querySelector('#app');
// Clear implicit confirmation tokens before any configuration/network error.
if(/(?:access_token|refresh_token|error_description)=/.test(location.hash)){
  history.replaceState(null,'',location.pathname+location.search);
  const notice=document.createElement('p');notice.setAttribute('role','status');notice.style.cssText='max-width:484px;margin:12px auto;padding:0 18px';
  notice.textContent='Bestätigungslink geöffnet. Bitte melde dich mit E-Mail und Passwort an.';
  document.querySelector('#storage-mode').after(notice);
}
try {
  const response=await fetch(new URL('./config.local.js',import.meta.url),{method:'HEAD',cache:'no-store'});
  const configured=await import(response.ok?'./config.local.js':'./config.js');
  const selected=new URLSearchParams(location.search).get('mode');
  if(selected&&!['local','supabase'].includes(selected))throw Object.assign(new Error(),{code:'CONFIG'});
  const options=selected==='local'?{mode:'local'}:selected==='supabase'?
    {mode:'supabase',config:configured.options?.config??configured.supabaseConfig}:configured.options;
  if(options.mode==='supabase'&&!options.config?.publishableKey)throw Object.assign(new Error(),{code:'KEY'});
  if(options.mode==='supabase'&&!isSecureContext)throw Object.assign(new Error(),{code:'HTTPS'});
  document.querySelectorAll('#storage-mode a').forEach(a=>{if(a.dataset.mode===options.mode)a.setAttribute('aria-current','page');});
  const store=await createStore(options);
  const engine=await createExerciseEngine({store});
  let unmount;
  try { unmount=mount(root,store,engine); } catch(error) { engine.dispose();store.dispose();throw error; }
  const cleanup=event=>{if(!event.persisted){removeEventListener('pagehide',cleanup);unmount();engine.dispose();store.dispose();}};
  addEventListener('pagehide',cleanup);
} catch (error) {
  root.replaceChildren();
  const main=document.createElement('main');main.style.padding='24px';
  const title=document.createElement('h1');title.textContent='Pulse konnte nicht starten';
  const message=document.createElement('p');message.textContent=error.code==='KEY'?'Für Supabase fehlt noch der Publishable Key. Bitte die Projektkonfiguration ergänzen oder oben ausdrücklich den lokalen Modus wählen.':error.code==='HTTPS'?'Der Cloudmodus benötigt HTTPS oder localhost. Der lokale WLAN-Test ist über HTTP möglich.':'Konfiguration oder Gerätespeicher nicht verfügbar. Es wurde kein Ersatzmodus gestartet. Bitte Konfiguration prüfen und neu laden.';
  const retry=document.createElement('button');retry.textContent='Neu laden';retry.onclick=()=>location.reload();
  main.append(title,message,retry);root.append(main);
}
