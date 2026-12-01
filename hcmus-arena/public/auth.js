export async function accountEmail(username) {
  const value=username.trim().toLowerCase();
  if(!value)throw Error('Username is required.');
  const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value));
  const hash=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
  return hash.slice(0,40)+'@members.arena.invalid';
}

export const authStorageKey = config => 'arena.auth.' + config.supabaseUrl;
function parseSession(raw) {
  try {
    const value=JSON.parse(raw);
    return typeof value?.access==='string' && value.access && typeof value.refresh==='string' && value.refresh &&
      Number.isFinite(value.expires) ? value : null;
  } catch { return null; }
}
function identity(value) {
  if(value?.userId)return value.userId;
  try { return JSON.parse(atob(value.access.split('.')[1].replace(/-/g,'+').replace(/_/g,'/'))).sub||null; }
  catch { return null; }
}
export function persistentSessionStorage(config, persistent, legacy) {
  const key=authStorageKey(config),marker=key+'.persistent-v1';
  try {
    if(!persistent.getItem(marker)) {
      if(!persistent.getItem(key)) {
        const previous=parseSession(legacy.getItem(key));
        if(previous)persistent.setItem(key,JSON.stringify(previous));
      }
      persistent.setItem(marker,'1');
    }
    legacy.removeItem(key);
    return persistent;
  } catch { return legacy; }
}

// Supabase verifies credentials; browser storage retains tokens, never passwords.
export function createClient(config, storage, request = fetch, options = {}) {
  const base = config.supabaseUrl;
  const key = authStorageKey(config);
  let session=null,storageAvailable=true;
  function current() {
    if(storageAvailable)try { session=parseSession(storage.getItem(key)); } catch { storageAvailable=false; }
    return session;
  }
  current();
  const locks=options.locks===undefined?globalThis.navigator?.locks:options.locks;
  const withLock=work=>locks?.request?locks.request(key,{mode:'exclusive'},work):work();
  let refreshing;
  function remember(value) {
    session = value;
    if(storageAvailable)try {
      if (value) storage.setItem(key, JSON.stringify(value));
      else storage.removeItem(key);
    } catch { storageAvailable=false; }
  }
  async function call(path, options = {}, bearer) {
    const headers = { apikey: config.supabasePublishableKey, ...options.headers };
    if (bearer) headers.Authorization = 'Bearer ' + bearer;
    if (options.body) headers['Content-Type'] = 'application/json';
    const response = await request(base + path, { ...options, headers, signal: AbortSignal.timeout(15000) });
    if (!response.ok) {
      const err = new Error(`Supabase request failed (${response.status}).`);
      err.status = response.status;
      throw err;
    }
    const body = await response.text();
    return body ? JSON.parse(body) : null;
  }
  const post = body => ({ method: 'POST', body: JSON.stringify(body) });
  function accept(tokens, fallbackIdentity) {
    if (!tokens?.access_token || !tokens.refresh_token || !(tokens.expires_in > 0)) throw Error('Invalid session.');
    const userId=tokens.user?.id||identity({access:tokens.access_token})||fallbackIdentity||identity(session);
    remember({ access: tokens.access_token, refresh: tokens.refresh_token, expires: Date.now() + tokens.expires_in * 1000, userId });
  }
  function required() { return Object.assign(Error('Sign in to continue.'),{status:401}); }
  async function token(force=false,rejectedAccess) {
    const usable=s=>s && s.expires>Date.now()+60000 && (!force || rejectedAccess && s.access!==rejectedAccess);
    if (!current()) throw required();
    if (usable(session)) return session.access;
    if (!refreshing) refreshing = withLock(async()=>{
      if(!current())throw required();
      if(usable(session))return session.access;
      const refresh=session.refresh;
      try {
        const tokens=await call('/auth/v1/token?grant_type=refresh_token',post({refresh_token:refresh}));
        if(current()?.refresh!==refresh) {
          if(!session)throw required();
          return session.access;
        }
        accept(tokens);
        return session.access;
      } catch(err) {
        const latest=current();
        if(latest && latest.refresh!==refresh)return latest.access;
        if([400,401,403].includes(err.status) && latest?.refresh===refresh)remember(null);
        throw err;
      }
    }).finally(()=>{refreshing=null;});
    return refreshing;
  }
  async function authorized(run) {
    const owner=identity(current());
    const unchanged=()=>{if(identity(current())!==owner)throw Object.assign(Error('Account changed. Reload the workspace.'),{status:403});};
    const access=await token();
    unchanged();
    try { return await run(access); }
    catch(err) {
      if(err.status!==401)throw err;
      unchanged();
      const renewed=await token(true,access);
      unchanged();
      try { return await run(renewed); }
      catch(retry) { if(retry.status===401 && current()?.access===renewed)remember(null);throw retry; }
    }
  }
  return {
    get signedIn() { return Boolean(current()); },
    get identity() { return identity(current()); },
    async signIn(username,password) {
      const email=await accountEmail(username);
      await withLock(async()=>accept(await call('/auth/v1/token?grant_type=password',post({email,password})),email));
    },
    sendCode: email => call('/auth/v1/otp', post({email,create_user:false})),
    verifyCode: async (email, code) => withLock(async()=>accept(await call('/auth/v1/verify', post({email,token:code,type:'email'})),email)),
    async signOut() {
      const outgoing=current();
      try {
        if(!outgoing)return;
        const access=await token();
        await withLock(async()=>{
          const latest=current();
          if(!latest || identity(latest)!==identity(outgoing))return;
          remember(null);
          await call('/auth/v1/logout?scope=local',{method:'POST'},access);
        });
      } finally { if(outgoing && current()?.refresh===outgoing.refresh)remember(null); }
    },
    rest(path, options) { return authorized(access=>call('/rest/v1/' + path,options,access)); },
    rpc(name, args={}) { return this.rest('rpc/' + name, post(args)); }
    ,async checkAC(manual=false){
      return authorized(async access=>{
        const response=await request('/api/check-ac',{method:'POST',headers:{Authorization:'Bearer '+access,'X-Arena-Check':manual?'manual':'background'},signal:AbortSignal.timeout(55000)});
        if(!response.ok)throw Object.assign(Error('Acceptance check unavailable'),{status:response.status});
        return response.json();
      });
    }
  };
}
