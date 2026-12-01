export function publicConfig(env) {
  const url = (env.SUPABASE_URL || '').replace(/\/$/,'');
  const key = env.SUPABASE_PUBLISHABLE_KEY || '';
  const mode = env.ARENA_MODE || (url || key || env.VERCEL ? 'live' : 'demo');
  if (!['live','demo'].includes(mode)) throw Error('ARENA_MODE must be demo or live.');
  if ((mode === 'live' || url || key) &&
      (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url) || !/^sb_publishable_[A-Za-z0-9_-]+$/.test(key))) {
    throw Error('Set SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY for this project.');
  }
  return { mode, supabaseUrl:url, supabasePublishableKey:key };
}
export const configModule = env => 'export const CONFIG = ' + JSON.stringify(publicConfig(env)) + ';\n';
