import { CONFIG } from './config.js';
import { createClient,authStorageKey,persistentSessionStorage } from './auth.js';

function authStorage() {
  try { return persistentSessionStorage(CONFIG,localStorage,sessionStorage); }
  catch {
    try { return sessionStorage; }
    catch { const memory=new Map();return {getItem:key=>memory.get(key),setItem:(key,value)=>memory.set(key,value),removeItem:key=>memory.delete(key)}; }
  }
}
// Demo never creates an auth client, so it cannot read or change the real session or team data.
export const demoMode = CONFIG.mode !== 'live' || new URLSearchParams(location.search).has('demo');
export const client = demoMode ? null : createClient(CONFIG, authStorage());
let owner=client?.identity;
if(client) {
  window.addEventListener('storage',event=>{
    if((event.key===authStorageKey(CONFIG)||event.key===null) && (!client.signedIn||client.identity!==owner))location.reload();
  });
}
export let slot;
export async function openWorkspace() {
  slot = await client.rpc('open_workspace');
  owner=client.identity;
}
