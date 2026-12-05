import { createStore } from '../store/persist';
import { settingsStore } from '../store/settings';
import { HttpAddon, catalogRequires, catalogSupports, normalizeManifestUrl, supportsResource } from './client';
import { TMDB_TRANSPORT_URL, tmdbAddon } from './tmdb';
import type {
  AddonTransport,
  CatalogDef,
  ExtraArgs,
  InstalledAddon,
  MetaDetail,
  MetaPreview,
  Stream,
  Subtitle,
} from './types';

const BUILTIN_PLACEHOLDER: InstalledAddon = {
  transportUrl: TMDB_TRANSPORT_URL,
  builtin: true,
  enabled: true,
  manifest: { id: 'org.watchhub.tmdb', version: '1.0.0', name: 'TMDB', types: ['movie', 'series'], catalogs: [], resources: [] },
};

export const addonsStore = createStore<InstalledAddon[]>('watchhub.addons', [BUILTIN_PLACEHOLDER]);
export const useAddons = () => addonsStore.use();

const transports = new Map<string, AddonTransport>();
export function transportFor(addon: InstalledAddon): AddonTransport {
  if (addon.transportUrl === TMDB_TRANSPORT_URL) return tmdbAddon;
  let t = transports.get(addon.transportUrl);
  if (!t) transports.set(addon.transportUrl, (t = new HttpAddon(addon.transportUrl)));
  return t;
}

export const enabledAddons = () => addonsStore.get().filter((a) => a.enabled);

/** Re-reads the built-in manifest (its catalogs depend on the API key and language). */
export async function refreshBuiltin() {
  const manifest = await tmdbAddon.manifest();
  addonsStore.set((list) => {
    const has = list.some((a) => a.transportUrl === TMDB_TRANSPORT_URL);
    const entry = { ...BUILTIN_PLACEHOLDER, manifest };
    return has
      ? list.map((a) => (a.transportUrl === TMDB_TRANSPORT_URL ? { ...a, manifest } : a))
      : [entry, ...list];
  });
}

let lastKey = settingsStore.get().tmdbApiKey + settingsStore.get().uiLanguage;
settingsStore.subscribe(() => {
  const k = settingsStore.get().tmdbApiKey + settingsStore.get().uiLanguage;
  if (k !== lastKey) {
    lastKey = k;
    refreshBuiltin().catch(console.error);
  }
});

export async function installAddon(input: string): Promise<InstalledAddon> {
  const transportUrl = normalizeManifestUrl(input);
  const manifest = await new HttpAddon(transportUrl).manifest();
  const addon: InstalledAddon = { transportUrl, manifest, enabled: true };
  addonsStore.set((list) => {
    const idx = list.findIndex((a) => a.transportUrl === transportUrl || (!a.builtin && a.manifest.id === manifest.id));
    if (idx >= 0) {
      const copy = [...list];
      copy[idx] = addon;
      return copy;
    }
    return [...list, addon];
  });
  return addon;
}

export function removeAddon(transportUrl: string) {
  addonsStore.set((list) => list.filter((a) => a.transportUrl !== transportUrl || a.builtin));
}

export function setAddonEnabled(transportUrl: string, enabled: boolean) {
  addonsStore.set((list) => list.map((a) => (a.transportUrl === transportUrl ? { ...a, enabled } : a)));
}

export function moveAddon(transportUrl: string, dir: -1 | 1) {
  addonsStore.set((list) => {
    const i = list.findIndex((a) => a.transportUrl === transportUrl);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= list.length) return list;
    const copy = [...list];
    [copy[i], copy[j]] = [copy[j], copy[i]];
    return copy;
  });
}

/** Refresh all remote manifests (e.g. on startup), keeping the old one on failure. */
export async function refreshAll() {
  await Promise.allSettled([
    refreshBuiltin(),
    ...addonsStore
      .get()
      .filter((a) => !a.builtin)
      .map(async (a) => {
        const manifest = await new HttpAddon(a.transportUrl).manifest();
        addonsStore.set((list) => list.map((x) => (x.transportUrl === a.transportUrl ? { ...x, manifest } : x)));
      }),
  ]);
}

// ---------- aggregation helpers ----------

export interface CatalogRef {
  addon: InstalledAddon;
  catalog: CatalogDef;
  key: string;
}

const refOf = (addon: InstalledAddon, catalog: CatalogDef): CatalogRef => ({
  addon,
  catalog,
  key: `${addon.transportUrl}|${catalog.type}|${catalog.id}`,
});

/** Catalogs that can be shown without user input (home board / discover). */
export function browsableCatalogs(list = enabledAddons()): CatalogRef[] {
  return list.flatMap((a) =>
    a.manifest.catalogs
      .filter((c) => catalogRequires(c).length === 0)
      .map((c) => refOf(a, c)),
  );
}

export function discoverCatalogs(list = enabledAddons()): CatalogRef[] {
  return list.flatMap((a) =>
    a.manifest.catalogs
      .filter((c) => catalogRequires(c).every((r) => r === 'genre'))
      .map((c) => refOf(a, c)),
  );
}

export function searchCatalogs(list = enabledAddons()): CatalogRef[] {
  return list.flatMap((a) => a.manifest.catalogs.filter((c) => catalogSupports(c, 'search')).map((c) => refOf(a, c)));
}

export async function fetchCatalog(ref: CatalogRef, extra?: ExtraArgs): Promise<MetaPreview[]> {
  const res = await transportFor(ref.addon).get<{ metas?: MetaPreview[] }>('catalog', ref.catalog.type, ref.catalog.id, extra);
  return (res.metas ?? []).filter((m) => m && m.id && m.name).map((m) => ({ ...m, type: m.type || ref.catalog.type }));
}

/**
 * Fetch full meta. Tries the addon the item came from first, then every
 * other addon that declares `meta` for the type/id prefix.
 */
export async function fetchMeta(type: string, id: string, preferredUrl?: string): Promise<{ meta: MetaDetail; addon: InstalledAddon }> {
  const candidates = enabledAddons().filter((a) => supportsResource(a, 'meta', type, id));
  candidates.sort((a, b) => Number(b.transportUrl === preferredUrl) - Number(a.transportUrl === preferredUrl));
  let lastErr: unknown = new Error('NO_META_ADDON');
  for (const addon of candidates) {
    try {
      const res = await transportFor(addon).get<{ meta?: MetaDetail }>('meta', type, id);
      if (res.meta && res.meta.name) return { meta: { ...res.meta, type: res.meta.type || type }, addon };
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr;
}

export interface StreamGroup {
  addon: InstalledAddon;
  streams: Stream[];
  error?: string;
  loading: boolean;
}

/** Ask every stream addon in parallel; `onUpdate` is called as each one answers. */
export function fetchStreams(type: string, id: string, onUpdate: (groups: StreamGroup[]) => void): () => void {
  let cancelled = false;
  const addons = enabledAddons().filter((a) => supportsResource(a, 'stream', type, id));
  const groups: StreamGroup[] = addons.map((addon) => ({ addon, streams: [], loading: true }));
  onUpdate([...groups]);
  addons.forEach((addon, i) => {
    transportFor(addon)
      .get<{ streams?: Stream[] }>('stream', type, id)
      .then((res) => (groups[i] = { addon, streams: res.streams ?? [], loading: false }))
      .catch((e) => (groups[i] = { addon, streams: [], loading: false, error: String(e?.message ?? e) }))
      .finally(() => !cancelled && onUpdate([...groups]));
  });
  return () => {
    cancelled = true;
  };
}

export async function fetchSubtitles(type: string, id: string, extra?: ExtraArgs): Promise<(Subtitle & { addonName: string })[]> {
  const addons = enabledAddons().filter((a) => supportsResource(a, 'subtitles', type, id));
  const results = await Promise.allSettled(
    addons.map(async (a) => {
      const res = await transportFor(a).get<{ subtitles?: Subtitle[] }>('subtitles', type, id, extra);
      return (res.subtitles ?? []).map((s) => ({ ...s, addonName: a.manifest.name }));
    }),
  );
  return results.flatMap((r) => (r.status === 'fulfilled' ? r.value : []));
}

export const RECOMMENDED_ADDONS = [
  { name: 'Cinemeta', url: 'https://v3-cinemeta.strem.io/manifest.json' },
  { name: 'OpenSubtitles v3', url: 'https://opensubtitles-v3.strem.io/manifest.json' },
];
