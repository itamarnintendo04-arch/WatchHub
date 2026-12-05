import { useSyncExternalStore } from 'react';
import { supabase } from './supabase';
import { authStore } from './auth';
import { addonsStore } from '../addons/registry';
import { libraryStore, type LibraryItem } from '../store/library';
import { settingsStore, type Settings } from '../store/settings';
import type { InstalledAddon } from '../addons/types';

/**
 * Keeps library, addons and settings in the user's row of `public.user_data`.
 *  - first sign-in on a device: local and cloud data are merged
 *  - afterwards: cloud is authoritative for addons/settings, library merges per item by updatedAt
 *  - local changes are pushed (debounced); cloud is re-read when the app regains focus
 */

type Row = {
  user_id: string;
  settings: Partial<Settings> | null;
  addons: InstalledAddon[] | null;
  library: Record<string, LibraryItem> | null;
  updated_at?: string;
};

export interface SyncState {
  status: 'off' | 'syncing' | 'synced' | 'error';
  lastSync: number | null;
  error: string | null;
}
let state: SyncState = { status: 'off', lastSync: null, error: null };
const listeners = new Set<() => void>();
const set = (p: Partial<SyncState>) => {
  state = { ...state, ...p };
  listeners.forEach((l) => l());
};
const store = { get: () => state, subscribe: (l: () => void) => (listeners.add(l), () => listeners.delete(l)) };
export const useSync = () => useSyncExternalStore(store.subscribe, store.get, store.get);

const SYNCED_USER_KEY = 'watchhub.syncedUser';
let applyingRemote = false;
let pushTimer: ReturnType<typeof setTimeout> | undefined;
let currentUser: string | null = null;

const stamp = (i?: LibraryItem) => (i ? i.updatedAt ?? i.progress?.updatedAt ?? i.addedAt ?? 0 : -1);

export function mergeLibrary(a: Record<string, LibraryItem>, b: Record<string, LibraryItem>) {
  const out: Record<string, LibraryItem> = { ...a };
  for (const [id, item] of Object.entries(b)) if (stamp(item) > stamp(out[id])) out[id] = item;
  return out;
}

export function mergeAddons(primary: InstalledAddon[], secondary: InstalledAddon[]) {
  const seen = new Set(primary.map((a) => a.transportUrl));
  return [...primary, ...secondary.filter((a) => !seen.has(a.transportUrl))];
}

async function pull(userId: string, firstTime: boolean) {
  if (!supabase) return;
  const { data, error } = await supabase.from('user_data').select('*').eq('user_id', userId).maybeSingle<Row>();
  if (error) throw error;
  if (!data) return; // nothing in the cloud yet – first push will create it
  applyingRemote = true;
  try {
    const localSettings = settingsStore.get();
    const remoteSettings = data.settings ?? {};
    settingsStore.set(
      firstTime
        ? { ...localSettings, ...remoteSettings, tmdbApiKey: remoteSettings.tmdbApiKey || localSettings.tmdbApiKey }
        : { ...localSettings, ...remoteSettings },
    );
    if (data.addons?.length) {
      addonsStore.set(firstTime ? mergeAddons(data.addons, addonsStore.get()) : data.addons);
    }
    libraryStore.set(mergeLibrary(libraryStore.get(), data.library ?? {}));
  } finally {
    applyingRemote = false;
  }
}

async function push(userId: string) {
  if (!supabase) return;
  const row: Row = {
    user_id: userId,
    settings: settingsStore.get(),
    addons: addonsStore.get(),
    library: libraryStore.get(),
    updated_at: new Date().toISOString(),
  };
  const { error } = await supabase.from('user_data').upsert(row);
  if (error) throw error;
}

async function fullSync(userId: string) {
  const firstTime = localStorage.getItem(SYNCED_USER_KEY) !== userId;
  set({ status: 'syncing', error: null });
  try {
    await pull(userId, firstTime);
    await push(userId);
    localStorage.setItem(SYNCED_USER_KEY, userId);
    set({ status: 'synced', lastSync: Date.now() });
  } catch (e) {
    set({ status: 'error', error: (e as Error).message });
  }
}

function schedulePush() {
  if (applyingRemote || !currentUser) return;
  clearTimeout(pushTimer);
  const uid = currentUser;
  pushTimer = setTimeout(async () => {
    set({ status: 'syncing' });
    try {
      await push(uid);
      set({ status: 'synced', lastSync: Date.now(), error: null });
    } catch (e) {
      set({ status: 'error', error: (e as Error).message });
    }
  }, 1500);
}

export const syncNow = () => (currentUser ? fullSync(currentUser) : Promise.resolve());

export function initSync() {
  if (!supabase) return;
  settingsStore.subscribe(schedulePush);
  addonsStore.subscribe(schedulePush);
  libraryStore.subscribe(schedulePush);

  const onAuth = () => {
    const uid = authStore.get().user?.id ?? null;
    if (uid === currentUser) return;
    currentUser = uid;
    if (uid) fullSync(uid);
    else set({ status: 'off', lastSync: null });
  };
  authStore.subscribe(onAuth);
  onAuth();

  let lastFocusSync = 0;
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && currentUser && Date.now() - lastFocusSync > 30000) {
      lastFocusSync = Date.now();
      fullSync(currentUser);
    }
  });
}
