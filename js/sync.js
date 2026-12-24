// KUSH — Offline-First Supabase Sync Engine (Ledger, Multi-Festival & Events)
import { getPendingEntries, markEntriesSynced, mergeExternalEntries } from './db.js';
import { DEFAULT_SUPABASE_URL, DEFAULT_SUPABASE_ANON_KEY } from './config.js';

const STORAGE_URL_KEY = 'kush_supabase_url';
const STORAGE_KEY_KEY = 'kush_supabase_anon_key';

let cachedClient = null;
let cachedConfigKey = '';
let activeSyncPromise = null;

export function getSupabaseConfig() {
  const localUrl = (localStorage.getItem(STORAGE_URL_KEY) || '').trim();
  const localKey = (localStorage.getItem(STORAGE_KEY_KEY) || '').trim();
  return {
    url: localUrl || DEFAULT_SUPABASE_URL.trim(),
    anonKey: localKey || DEFAULT_SUPABASE_ANON_KEY.trim()
  };
}

export function saveSupabaseConfig(url, anonKey) {
  localStorage.setItem(STORAGE_URL_KEY, (url || '').trim());
  localStorage.setItem(STORAGE_KEY_KEY, (anonKey || '').trim());
  cachedClient = null;
  cachedConfigKey = '';
}

export function clearSupabaseConfig() {
  localStorage.removeItem(STORAGE_URL_KEY);
  localStorage.removeItem(STORAGE_KEY_KEY);
  cachedClient = null;
  cachedConfigKey = '';
}

export function isSupabaseConfigured() {
  const { url, anonKey } = getSupabaseConfig();
  return Boolean(url && anonKey && window.supabase);
}

export function consumeSyncLinkParam() {
  try {
    const params = new URLSearchParams(window.location.search);
    const encoded = params.get('supa');
    if (!encoded) return false;
    const b64 = encoded.replace(/-/g, '+').replace(/_/g, '/');
    const pad = b64.length % 4 ? '='.repeat(4 - (b64.length % 4)) : '';
    const data = JSON.parse(atob(b64 + pad));
    if (data && data.url && data.key) {
      saveSupabaseConfig(data.url, data.key);
      params.delete('supa');
      const nextSearch = params.toString();
      const nextUrl = window.location.pathname + (nextSearch ? `?${nextSearch}` : '') + window.location.hash;
      window.history.replaceState({}, '', nextUrl);
      return true;
    }
  } catch {
    // ignore malformed sync param
  }
  return false;
}

export function buildTeamSyncLink(targetUrl) {
  const { url, anonKey } = getSupabaseConfig();
  if (!url || !anonKey) return '';
  const raw = btoa(JSON.stringify({ url, key: anonKey }));
  const b64u = raw.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const u = new URL(targetUrl);
  u.searchParams.set('supa', b64u);
  return u.toString();
}

function getClient() {
  const { url, anonKey } = getSupabaseConfig();
  if (!url || !anonKey || !window.supabase) return null;
  const key = `${url}|${anonKey}`;
  if (cachedClient && cachedConfigKey === key) return cachedClient;

  cachedClient = window.supabase.createClient(url, anonKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false
    }
  });
  cachedConfigKey = key;
  return cachedClient;
}

function cloudRowKey(year, festivalId = 'ganesh', kind = 'events') {
  const y = Number(year) || 2026;
  const f = String(festivalId || 'ganesh');
  if (f === 'ganesh' && kind === 'events') return y;
  if (f === 'ganesh' && kind === 'video') return -Math.abs(y);
  const str = `${kind}:${f}:${y}`;
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return -((Math.abs(h) % 900000) + 10000);
}

export async function pushFestivalConfigToCloud(activeFestivalId, festivals) {
  if (!navigator.onLine) return false;
  const client = getClient();
  if (!client) return false;
  try {
    const { error } = await client
      .from('festival_events')
      .upsert(
        {
          year: -999999,
          events: [{ activeFestivalId, festivals }],
          updated_at: new Date().toISOString()
        },
        { onConflict: 'year' }
      );
    return !error;
  } catch {
    return false;
  }
}

export async function pullFestivalConfigFromCloud() {
  if (!navigator.onLine) return null;
  const client = getClient();
  if (!client) return null;
  try {
    const { data, error } = await client
      .from('festival_events')
      .select('events')
      .eq('year', -999999)
      .maybeSingle();
    if (error || !data || !Array.isArray(data.events) || !data.events[0]) return null;
    const cfg = data.events[0];
    if (!Array.isArray(cfg.festivals) || cfg.festivals.length === 0) return null;
    return cfg;
  } catch {
    return null;
  }
}

export async function pushEventsToCloud(year, eventsList, festivalId = 'ganesh') {
  if (!navigator.onLine) return false;
  const client = getClient();
  if (!client) return false;
  try {
    const { error } = await client
      .from('festival_events')
      .upsert(
        {
          year: cloudRowKey(year, festivalId, 'events'),
          events: Array.isArray(eventsList) ? eventsList : [],
          updated_at: new Date().toISOString()
        },
        { onConflict: 'year' }
      );
    return !error;
  } catch {
    return false;
  }
}

export async function pullEventsFromCloud(year, festivalId = 'ganesh') {
  if (!navigator.onLine) return null;
  const client = getClient();
  if (!client) return null;
  try {
    const { data, error } = await client
      .from('festival_events')
      .select('events')
      .eq('year', cloudRowKey(year, festivalId, 'events'))
      .maybeSingle();
    if (error || !data || !Array.isArray(data.events)) return null;
    return data.events;
  } catch {
    return null;
  }
}

export async function pushPublicVideoToCloud(year, videosOrObj, festivalId = 'ganesh') {
  if (!navigator.onLine) return false;
  const client = getClient();
  if (!client) return false;
  const payload = Array.isArray(videosOrObj) ? videosOrObj : (videosOrObj ? [videosOrObj] : []);
  try {
    const { error } = await client
      .from('festival_events')
      .upsert(
        {
          year: cloudRowKey(year, festivalId, 'video'),
          events: payload,
          updated_at: new Date().toISOString()
        },
        { onConflict: 'year' }
      );
    return !error;
  } catch {
    return false;
  }
}

export async function pullPublicVideosFromCloud(year, festivalId = 'ganesh') {
  if (!navigator.onLine) return undefined;
  const client = getClient();
  if (!client) return undefined;
  try {
    const { data, error } = await client
      .from('festival_events')
      .select('events')
      .eq('year', cloudRowKey(year, festivalId, 'video'))
      .maybeSingle();
    if (error || !data || !Array.isArray(data.events)) return undefined;
    return data.events;
  } catch {
    return undefined;
  }
}

export async function pullPublicVideoFromCloud(year, festivalId = 'ganesh') {
  const list = await pullPublicVideosFromCloud(year, festivalId);
  if (list === undefined) return undefined;
  return list[0] || null;
}

export async function pushHeroSlidesToCloud(year, slides, festivalId = 'ganesh') {
  if (!navigator.onLine) return false;
  const client = getClient();
  if (!client) return false;
  try {
    const { error } = await client
      .from('festival_events')
      .upsert(
        {
          year: cloudRowKey(year, festivalId, 'slides'),
          events: Array.isArray(slides) ? slides : [],
          updated_at: new Date().toISOString()
        },
        { onConflict: 'year' }
      );
    return !error;
  } catch {
    return false;
  }
}

export async function pullHeroSlidesFromCloud(year, festivalId = 'ganesh') {
  if (!navigator.onLine) return undefined;
  const client = getClient();
  if (!client) return undefined;
  try {
    const { data, error } = await client
      .from('festival_events')
      .select('events')
      .eq('year', cloudRowKey(year, festivalId, 'slides'))
      .maybeSingle();
    if (error || !data || !Array.isArray(data.events)) return undefined;
    return data.events;
  } catch {
    return undefined;
  }
}

export async function syncWithSupabase(year) {
  if (activeSyncPromise) return activeSyncPromise;

  activeSyncPromise = (async () => {
    if (!navigator.onLine) {
      return { ok: false, reason: 'offline', pushed: 0, pulled: 0 };
    }
    const client = getClient();
    if (!client) {
      return { ok: false, reason: 'not_configured', pushed: 0, pulled: 0 };
    }

    let pushed = 0;
    let pulled = 0;

    const pending = await getPendingEntries();
    if (pending.length > 0) {
      const BATCH_SIZE = 250;
      for (let i = 0; i < pending.length; i += BATCH_SIZE) {
        const chunk = pending.slice(i, i + BATCH_SIZE);
        const rows = chunk.map((e) => ({
          id: e.id,
          year: e.year,
          festival_id: e.festival_id || 'ganesh',
          entry_type: e.entry_type,
          date: e.date,
          name_or_item: e.name_or_item,
          amount: e.amount,
          payment_mode: e.payment_mode,
          category: e.category,
          member_name: e.member_name,
          mobile: e.mobile,
          in_kind_item: e.in_kind_item,
          notes: e.notes,
          ref_entry_id: e.ref_entry_id,
          created_by: e.created_by,
          created_at: e.created_at,
          device_id: e.device_id
        }));

        let { error: pushErr } = await client
          .from('ledger_entries')
          .upsert(rows, { onConflict: 'id', ignoreDuplicates: true });

        if (pushErr && /festival_id/i.test(pushErr.message || '')) {
          const compatRows = rows.map(({ festival_id, ...rest }) => rest);
          ({ error: pushErr } = await client
            .from('ledger_entries')
            .upsert(compatRows, { onConflict: 'id', ignoreDuplicates: true }));
        }

        if (pushErr) {
          throw new Error(`Push failed: ${pushErr.message}`);
        }
        await markEntriesSynced(chunk.map((p) => p.id));
        pushed += chunk.length;
      }
    }

    const PAGE_SIZE = 1000;
    let offset = 0;
    while (true) {
      const { data, error: pullErr } = await client
        .from('ledger_entries')
        .select('*')
        .eq('year', Number(year))
        .order('created_at', { ascending: false })
        .order('id', { ascending: true })
        .range(offset, offset + PAGE_SIZE - 1);

      if (pullErr) {
        throw new Error(`Pull failed: ${pullErr.message}`);
      }
      if (!data || data.length === 0) break;
      pulled += await mergeExternalEntries(data, true);
      if (data.length < PAGE_SIZE) break;
      offset += PAGE_SIZE;
    }

    localStorage.setItem('kush_last_sync', new Date().toISOString());
    return { ok: true, pushed, pulled };
  })();

  try {
    return await activeSyncPromise;
  } finally {
    activeSyncPromise = null;
  }
}

export async function pullPublicLedgerEntriesFromCloud(year) {
  if (!navigator.onLine) return 0;
  const client = getClient();
  if (!client) return 0;
  try {
    let pulled = 0;
    const PAGE_SIZE = 1000;
    let offset = 0;
    while (true) {
      const { data, error } = await client
        .from('ledger_entries')
        .select('*')
        .eq('year', Number(year))
        .order('created_at', { ascending: false })
        .range(offset, offset + PAGE_SIZE - 1);
      if (error || !data || data.length === 0) break;
      pulled += await mergeExternalEntries(data, true);
      if (data.length < PAGE_SIZE) break;
      offset += PAGE_SIZE;
    }
    return pulled;
  } catch {
    return 0;
  }
}

export function subscribeToLedgerRealtime(onChange) {
  const client = getClient();
  if (!client || typeof onChange !== 'function') return () => {};
  try {
    const channel = client
      .channel(`kush-public-ledger-${Date.now()}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'ledger_entries' },
        () => { onChange(); }
      )
      .subscribe();
    return () => {
      try {
        client.removeChannel(channel);
      } catch {
        // ignore
      }
    };
  } catch {
    return () => {};
  }
}
