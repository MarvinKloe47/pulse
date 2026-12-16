import {createStore} from './core/store.js';
import {mount} from './ui/app.js';
const root=document.querySelector('#app');
try {
  const response=await fetch(new URL('./config.local.js',import.meta.url),{method:'HEAD',cache:'no-store'});
  const {options}=await import(response.ok?'./config.local.js':'./config.js');
  if(options.mode==='supabase'&&!isSecureContext)throw Object.assign(new Error(),{code:'HTTPS'});
  const store=await createStore(options);
  const unmount=mount(root,store);
  addEventListener('pagehide',event=>{if(!event.persisted){unmount();store.dispose();}},{once:true});
} catch (error) {
  root.replaceChildren();
  const main=document.createElement('main');main.style.padding='24px';
  const title=document.createElement('h1');title.textContent='Pulse konnte nicht starten';
  const message=document.createElement('p');message.textContent=error.code==='HTTPS'?'Der Cloudmodus benötigt HTTPS oder localhost. Der lokale WLAN-Test ist über HTTP möglich.':'Konfiguration oder Gerätespeicher nicht verfügbar. Es wurde kein Ersatzmodus gestartet. Bitte Konfiguration prüfen und neu laden.';
  const retry=document.createElement('button');retry.textContent='Neu laden';retry.onclick=()=>location.reload();
  main.append(title,message,retry);root.append(main);
}
