import type { AddonTransport, CatalogDef, ExtraArgs, InstalledAddon, Manifest } from './types';

/**
 * Turns whatever the user pasted into a canonical manifest URL.
 * Accepts: https://host/path/manifest.json, stremio://host/path/manifest.json,
 * or a base URL without /manifest.json.
 */
export function normalizeManifestUrl(input: string): string {
  let url = input.trim();
  if (!url) throw new Error('empty url');
  if (url.startsWith('stremio://')) url = 'https://' + url.slice('stremio://'.length);
  if (!/^https?:\/\//i.test(url)) url = 'https://' + url;
  const parsed = new URL(url);
  if (!parsed.pathname.endsWith('/manifest.json')) {
    parsed.pathname = parsed.pathname.replace(/\/+$/, '') + '/manifest.json';
  }
  return parsed.toString();
}

export function baseUrlOf(transportUrl: string): string {
  const u = new URL(transportUrl);
  u.pathname = u.pathname.replace(/\/manifest\.json$/, '');
  u.search = '';
  u.hash = '';
  return u.toString().replace(/\/+$/, '');
}

/** Encodes extra args as the Stremio path segment: genre=Action&skip=20 */
export function encodeExtra(extra?: ExtraArgs): string {
  if (!extra) return '';
  const parts = Object.entries(extra)
    .filter(([, v]) => v !== undefined && v !== '')
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`);
  return parts.join('&');
}

export function buildResourceUrl(
  transportUrl: string,
  resource: string,
  type: string,
  id: string,
  extra?: ExtraArgs,
): string {
  const extraStr = encodeExtra(extra);
  // keep ':' raw – series video ids look like tt1234567:1:2
  const idPart = encodeURIComponent(id).replace(/%3A/gi, ':');
  return `${baseUrlOf(transportUrl)}/${resource}/${encodeURIComponent(type)}/${idPart}${
    extraStr ? '/' + extraStr : ''
  }.json`;
}

const responseCache = new Map<string, { at: number; data: Promise<unknown> }>();
const CACHE_MS = 10 * 60 * 1000;

async function fetchJson<T>(url: string, timeoutMs = 20000): Promise<T> {
  const cached = responseCache.get(url);
  if (cached && Date.now() - cached.at < CACHE_MS) return cached.data as Promise<T>;
  const promise = (async () => {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const res = await fetch(url, { signal: ctrl.signal, headers: { Accept: 'application/json' } });
      if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
      return (await res.json()) as T;
    } finally {
      clearTimeout(timer);
    }
  })();
  responseCache.set(url, { at: Date.now(), data: promise });
  promise.catch(() => responseCache.delete(url));
  return promise;
}

export class HttpAddon implements AddonTransport {
  constructor(public transportUrl: string) {}

  manifest(): Promise<Manifest> {
    return fetchJson<Manifest>(this.transportUrl).then(validateManifest);
  }

  get<T>(resource: string, type: string, id: string, extra?: ExtraArgs): Promise<T> {
    return fetchJson<T>(buildResourceUrl(this.transportUrl, resource, type, id, extra));
  }
}

export function validateManifest(m: Manifest): Manifest {
  if (!m || typeof m !== 'object' || !m.id || !m.name) {
    throw new Error('Invalid manifest: missing id/name');
  }
  return {
    ...m,
    version: m.version ?? '0.0.0',
    types: Array.isArray(m.types) ? m.types : [],
    catalogs: Array.isArray(m.catalogs) ? m.catalogs : [],
    resources: Array.isArray(m.resources) ? m.resources : [],
  };
}

/** Does the addon declare `resource` for this type/id (respecting idPrefixes)? */
export function supportsResource(addon: InstalledAddon, resource: string, type: string, id?: string): boolean {
  const m = addon.manifest;
  for (const r of m.resources) {
    const name = typeof r === 'string' ? r : r.name;
    if (name !== resource) continue;
    const types = (typeof r === 'object' && r.types) || m.types;
    const prefixes = (typeof r === 'object' && r.idPrefixes) || m.idPrefixes;
    if (types && types.length && !types.includes(type)) continue;
    if (id && prefixes && prefixes.length && !prefixes.some((p) => id.startsWith(p))) continue;
    return true;
  }
  return false;
}

export function catalogExtras(cat: CatalogDef) {
  const extra = cat.extra ?? [];
  const names = new Set(extra.map((e) => e.name));
  for (const n of cat.extraSupported ?? []) if (!names.has(n)) extra.push({ name: n });
  for (const n of cat.extraRequired ?? []) {
    const e = extra.find((x) => x.name === n);
    if (e) e.isRequired = true;
  }
  return extra;
}

export function catalogRequires(cat: CatalogDef): string[] {
  return catalogExtras(cat).filter((e) => e.isRequired).map((e) => e.name);
}

export function catalogSupports(cat: CatalogDef, extraName: string): boolean {
  return catalogExtras(cat).some((e) => e.name === extraName);
}

export function catalogGenres(cat: CatalogDef): string[] {
  const g = catalogExtras(cat).find((e) => e.name === 'genre');
  return g?.options ?? cat.genres ?? [];
}
