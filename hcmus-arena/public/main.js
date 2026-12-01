import { client, openWorkspace } from './workspace.js';
import { TEAM } from './data.js';

const root = document.querySelector('#app');
function gate(message = '') {
  const linked=client.signedIn;
  root.innerHTML=`<main class="content" style="max-width:500px"><div class="hero metal"><div class="eyebrow">HCMUS · ICPC · METALLIC EDITION</div><h2>${TEAM}</h2></div>
    <form class="panel pad stack"><h1>${linked?'Team workspace':'Team sign-in'}</h1>
    ${linked?'':'<label class="field">Username<input required name="username" autocomplete="username" autofocus></label><label class="field">Password<input required type="password" name="password" autocomplete="current-password"></label>'}
    <p class="small" role="status"></p><button type="submit" class="btn primary">${linked?'Retry connection':'Sign in'}</button>
    ${linked?'<button type="button" class="btn" id="change-user">Use another account</button>':''}</form></main>`;
  root.querySelector('[role=status]').textContent=message;
  const form=root.querySelector('form');
  form.onsubmit=async event=>{
    event.preventDefault();
    const data=new FormData(form);
    for(const control of form.elements)control.disabled=true;
    try{
      if(!linked)await client.signIn(data.get('username'),data.get('password'));
      await enter();
    }catch(err){
      gate(err.status===429?'Too many attempts. Try again later.':'Sign-in failed. Check your username and password.');
    }
  };
  const change=root.querySelector('#change-user');
  if(change)change.onclick=async()=>{
    try{await client.signOut();gate();}
    catch{gate('Local session cleared. Could not contact the authentication service.');}
  };
}
async function enter() {
  try {
    const [,app]=await Promise.all([openWorkspace(),import('./app.js')]);
    await app.startApp();
  } catch (err) {
    gate(err.status === 403 ? 'This account has no linked team slot.' : 'Could not load the team workspace. Check the connection and retry.');
  }
}
if (!client) root.textContent='Configure Supabase to open your team workspace.';
else if (client.signedIn) await enter();
else gate();
