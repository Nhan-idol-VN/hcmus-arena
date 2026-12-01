import { CONFIG } from './config.js';
import { createClient,authStorageKey,persistentSessionStorage } from './auth.js';

function authStorage() {
  try { return persistentSessionStorage(CONFIG,localStorage,sessionStorage); }
  catch {
    try { return sessionStorage; }
    catch { const memory=new Map();return {getItem:key=>memory.get(key),setItem:(key,value)=>memory.set(key,value),removeItem:key=>memory.delete(key)}; }
  }
}
export const client = CONFIG.mode === 'live' ? createClient(CONFIG, authStorage()) : null;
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
