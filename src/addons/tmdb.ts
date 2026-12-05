import type { AddonTransport, CatalogDef, ExtraArgs, Manifest, MetaDetail, MetaPreview, Video } from './types';
import { settingsStore, tmdbLanguage } from '../store/settings';

/**
 * Built-in TMDB addon. Implements the same interface as a remote Stremio addon,
 * so the rest of the app does not care where the catalog comes from.
 *
 * Catalog items use `tmdb:<id>` ids; meta responses resolve to IMDb ids (tt...)
 * whenever TMDB knows them, so stream addons (which mostly key on IMDb ids)
 * can serve streams for TMDB items.
 */

export const TMDB_TRANSPORT_URL = 'builtin://tmdb/manifest.json';
const API = 'https://api.themoviedb.org/3';
const IMG = 'https://image.tmdb.org/t/p';
const PAGE_SIZE = 20;

type TmdbKind = 'movie' | 'tv';
const kindOf = (type: string): TmdbKind => (type === 'series' ? 'tv' : 'movie');

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Json = any;

const cache = new Map<string, Promise<Json>>();

async function tmdb(path: string, params: Record<string, string | number | undefined> = {}): Promise<Json> {
  const key = settingsStore.get().tmdbApiKey.trim();
  if (!key) throw new Error('TMDB_KEY_MISSING');
  const url = new URL(API + path);
  url.searchParams.set('language', tmdbLanguage());
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== '') url.searchParams.set(k, String(v));
  const headers: Record<string, string> = { Accept: 'application/json' };
  // v4 "read access token" (JWT) goes in a header; v3 key goes in the query.
  if (key.startsWith('eyJ')) headers.Authorization = `Bearer ${key}`;
  else url.searchParams.set('api_key', key);

  const cacheKey = url.toString() + '|' + key.slice(0, 6);
  const hit = cache.get(cacheKey);
  if (hit) return hit;
  const p = fetch(url.toString(), { headers }).then(async (r) => {
    if (!r.ok) throw new Error(`TMDB HTTP ${r.status}`);
    return r.json();
  });
  cache.set(cacheKey, p);
  p.catch(() => cache.delete(cacheKey));
  return p;
}

const L = () => (settingsStore.get().uiLanguage === 'he' ? HE : EN);
const HE = { trending: 'פופולרי השבוע', popular: 'פופולרי', top: 'המדורגים ביותר', search: 'חיפוש' };
const EN = { trending: 'Trending', popular: 'Popular', top: 'Top Rated', search: 'Search' };

async function genreList(kind: TmdbKind): Promise<{ id: number; name: string }[]> {
  try {
    const res = await tmdb(`/genre/${kind}/list`);
    return res.genres ?? [];
  } catch {
    return [];
  }
}

function toPreview(item: Json, type: string): MetaPreview {
  const date: string | undefined = item.release_date || item.first_air_date;
  return {
    id: `tmdb:${item.id}`,
    type,
    name: item.title || item.name || item.original_title || item.original_name,
    poster: item.poster_path ? `${IMG}/w342${item.poster_path}` : undefined,
    background: item.backdrop_path ? `${IMG}/w1280${item.backdrop_path}` : undefined,
    description: item.overview,
    releaseInfo: date ? date.slice(0, 4) : undefined,
    imdbRating: item.vote_average ? Number(item.vote_average).toFixed(1) : undefined,
    posterShape: 'poster',
  };
}

export class TmdbAddon implements AddonTransport {
  async manifest(): Promise<Manifest> {
    const l = L();
    const hasKey = !!settingsStore.get().tmdbApiKey.trim();
    const [movieGenres, tvGenres] = hasKey ? await Promise.all([genreList('movie'), genreList('tv')]) : [[], []];
    const catalogs: CatalogDef[] = [];
    for (const [type, genres] of [
      ['movie', movieGenres],
      ['series', tvGenres],
    ] as const) {
      const genreExtra = { name: 'genre', options: genres.map((g) => g.name) };
      catalogs.push(
        { type, id: 'tmdb.trending', name: `TMDB ${l.trending}`, extra: [{ name: 'skip' }] },
        { type, id: 'tmdb.popular', name: `TMDB ${l.popular}`, extra: [genreExtra, { name: 'skip' }] },
        { type, id: 'tmdb.top', name: `TMDB ${l.top}`, extra: [genreExtra, { name: 'skip' }] },
        { type, id: 'tmdb.search', name: `TMDB ${l.search}`, extra: [{ name: 'search', isRequired: true }] },
      );
    }
    return {
      id: 'org.watchhub.tmdb',
      version: '1.0.0',
      name: 'TMDB',
      description:
        settingsStore.get().uiLanguage === 'he'
          ? 'קטלוג סרטים וסדרות מובנה מ-The Movie Database'
          : 'Built-in movie & series catalog from The Movie Database',
      logo: 'https://www.themoviedb.org/assets/2/v4/logos/v2/blue_square_2-d537fb228cf3ded904ef09b136fe3fec72548ebc1fea3fbbd1ad9e36364db38b.svg',
      types: ['movie', 'series'],
      catalogs,
      resources: ['catalog', { name: 'meta', types: ['movie', 'series'], idPrefixes: ['tmdb:', 'tt'] }],
      idPrefixes: ['tmdb:', 'tt'],
    };
  }

  async get<T>(resource: string, type: string, id: string, extra: ExtraArgs = {}): Promise<T> {
    if (resource === 'catalog') return { metas: await this.catalog(type, id, extra) } as T;
    if (resource === 'meta') return { meta: await this.meta(type, id) } as T;
    throw new Error(`TMDB addon does not support ${resource}`);
  }

  private async catalog(type: string, id: string, extra: ExtraArgs): Promise<MetaPreview[]> {
    const kind = kindOf(type);
    const page = Math.floor(Number(extra.skip ?? 0) / PAGE_SIZE) + 1;
    let genreId: number | undefined;
    if (extra.genre) {
      const genres = await genreList(kind);
      genreId = genres.find((g) => g.name === extra.genre)?.id;
    }
    let res: Json;
    switch (id) {
      case 'tmdb.trending':
        res = await tmdb(`/trending/${kind}/week`, { page });
        break;
      case 'tmdb.popular':
        res = genreId
          ? await tmdb(`/discover/${kind}`, { page, with_genres: genreId, sort_by: 'popularity.desc' })
          : await tmdb(`/${kind}/popular`, { page });
        break;
      case 'tmdb.top':
        res = genreId
          ? await tmdb(`/discover/${kind}`, {
              page,
              with_genres: genreId,
              sort_by: 'vote_average.desc',
              'vote_count.gte': 300,
            })
          : await tmdb(`/${kind}/top_rated`, { page });
        break;
      case 'tmdb.search':
        if (!extra.search) return [];
        res = await tmdb(`/search/${kind}`, { query: String(extra.search), page });
        break;
      default:
        return [];
    }
    return (res.results ?? []).map((r: Json) => toPreview(r, type));
  }

  private async resolveTmdbId(type: string, id: string): Promise<number> {
    if (id.startsWith('tmdb:')) return Number(id.slice(5).split(':')[0]);
    const imdb = id.split(':')[0];
    const res = await tmdb(`/find/${imdb}`, { external_source: 'imdb_id' });
    const list = type === 'series' ? res.tv_results : res.movie_results;
    if (!list?.length) throw new Error('not found on TMDB');
    return list[0].id;
  }

  private async meta(type: string, id: string): Promise<MetaDetail> {
    const kind = kindOf(type);
    const tmdbId = await this.resolveTmdbId(type, id);
    const lang = tmdbLanguage().slice(0, 2);
    const d = await tmdb(`/${kind}/${tmdbId}`, {
      append_to_response: 'external_ids,credits,videos,images',
      include_image_language: `${lang},en,null`,
      include_video_language: `${lang},en,null`,
    });
    const imdbId: string | undefined = d.imdb_id || d.external_ids?.imdb_id || undefined;
    const metaId = imdbId || `tmdb:${tmdbId}`;
    const base = toPreview(d, type);
    const logoPath = d.images?.logos?.[0]?.file_path;
    const cast: string[] = (d.credits?.cast ?? []).slice(0, 10).map((c: Json) => c.name);
    const director: string[] = (d.credits?.crew ?? [])
      .filter((c: Json) => c.job === 'Director' || c.job === 'Creator')
      .map((c: Json) => c.name);
    const genres: string[] = (d.genres ?? []).map((g: Json) => g.name);
    const runtime = d.runtime || d.episode_run_time?.[0];

    const meta: MetaDetail = {
      ...base,
      id: metaId,
      imdb_id: imdbId,
      background: d.backdrop_path ? `${IMG}/original${d.backdrop_path}` : base.background,
      poster: d.poster_path ? `${IMG}/w500${d.poster_path}` : base.poster,
      logo: logoPath ? `${IMG}/w500${logoPath}` : undefined,
      genres,
      cast,
      director,
      runtime: runtime ? (settingsStore.get().uiLanguage === 'he' ? `${runtime} דק׳` : `${runtime} min`) : undefined,
      released: d.release_date || d.first_air_date,
      country: d.production_countries?.map((c: Json) => c.name).join(', '),
      website: d.homepage || undefined,
      trailers: (d.videos?.results ?? [])
        .filter((v: Json) => v.site === 'YouTube' && (v.type === 'Trailer' || v.type === 'Teaser'))
        .slice(0, 3)
        .map((v: Json) => ({ source: v.key, type: v.type })),
      links: [
        ...genres.map((g) => ({ name: g, category: 'Genres', url: `#/discover/${type}?genre=${encodeURIComponent(g)}` })),
        ...cast.map((c) => ({ name: c, category: 'Cast', url: `#/search?q=${encodeURIComponent(c)}` })),
      ],
    };

    if (kind === 'movie') {
      meta.behaviorHints = { defaultVideoId: metaId };
    } else {
      meta.videos = await this.episodes(tmdbId, d.seasons ?? [], metaId);
      if (d.first_air_date) {
        const end = d.status === 'Ended' && d.last_air_date ? d.last_air_date.slice(0, 4) : '';
        meta.releaseInfo = `${d.first_air_date.slice(0, 4)}-${end}`;
      }
    }
    return meta;
  }

  private async episodes(tmdbId: number, seasons: Json[], metaId: string): Promise<Video[]> {
    const numbers: number[] = seasons.map((s: Json) => s.season_number);
    const videos: Video[] = [];
    // TMDB allows up to 20 append_to_response entries per request.
    for (let i = 0; i < numbers.length; i += 20) {
      const chunk = numbers.slice(i, i + 20);
      const res = await tmdb(`/tv/${tmdbId}`, { append_to_response: chunk.map((n) => `season/${n}`).join(',') });
      for (const n of chunk) {
        for (const ep of res[`season/${n}`]?.episodes ?? []) {
          videos.push({
            id: `${metaId}:${n}:${ep.episode_number}`,
            title: ep.name,
            season: n,
            episode: ep.episode_number,
            released: ep.air_date ? new Date(ep.air_date).toISOString() : undefined,
            overview: ep.overview,
            thumbnail: ep.still_path ? `${IMG}/w300${ep.still_path}` : undefined,
          });
        }
      }
    }
    return videos;
  }
}

export const tmdbAddon = new TmdbAddon();
