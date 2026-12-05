// Types for the Stremio addon protocol.
// https://github.com/Stremio/stremio-addon-sdk/tree/master/docs/api

export type ContentType = 'movie' | 'series' | 'channel' | 'tv' | string;

export interface ExtraDef {
  name: string;
  isRequired?: boolean;
  options?: string[];
  optionsLimit?: number;
}

export interface CatalogDef {
  type: ContentType;
  id: string;
  name?: string;
  extra?: ExtraDef[];
  /** legacy */
  extraSupported?: string[];
  /** legacy */
  extraRequired?: string[];
  genres?: string[];
}

export interface ResourceDef {
  name: string;
  types?: ContentType[];
  idPrefixes?: string[];
}

export interface Manifest {
  id: string;
  version: string;
  name: string;
  description?: string;
  logo?: string;
  background?: string;
  types: ContentType[];
  catalogs: CatalogDef[];
  resources: (string | ResourceDef)[];
  idPrefixes?: string[];
  behaviorHints?: {
    adult?: boolean;
    p2p?: boolean;
    configurable?: boolean;
    configurationRequired?: boolean;
  };
}

export interface Video {
  id: string;
  title?: string;
  name?: string;
  released?: string;
  thumbnail?: string;
  overview?: string;
  season?: number;
  episode?: number;
  streams?: Stream[];
}

export interface MetaLink {
  name: string;
  category: string;
  url: string;
}

export interface MetaPreview {
  id: string;
  type: ContentType;
  name: string;
  poster?: string;
  posterShape?: 'square' | 'poster' | 'landscape';
  background?: string;
  logo?: string;
  description?: string;
  releaseInfo?: string;
  imdbRating?: string;
  genres?: string[];
  links?: MetaLink[];
}

export interface MetaDetail extends MetaPreview {
  videos?: Video[];
  runtime?: string;
  released?: string;
  country?: string;
  language?: string;
  website?: string;
  trailers?: { source: string; type: string }[];
  imdb_id?: string;
  behaviorHints?: { defaultVideoId?: string; hasScheduledVideos?: boolean };
  cast?: string[];
  director?: string[];
}

export interface Stream {
  url?: string;
  ytId?: string;
  infoHash?: string;
  fileIdx?: number;
  externalUrl?: string;
  name?: string;
  title?: string;
  description?: string;
  sources?: string[];
  subtitles?: Subtitle[];
  behaviorHints?: {
    notWebReady?: boolean;
    bingeGroup?: string;
    countryWhitelist?: string[];
    filename?: string;
    proxyHeaders?: { request?: Record<string, string>; response?: Record<string, string> };
  };
}

export interface Subtitle {
  id: string;
  url: string;
  lang: string;
}

export type ExtraArgs = Record<string, string | number | undefined>;

/** Anything that can answer addon requests: a remote HTTP addon or a built-in one. */
export interface AddonTransport {
  manifest(): Promise<Manifest>;
  get<T>(resource: string, type: string, id: string, extra?: ExtraArgs): Promise<T>;
}

export interface InstalledAddon {
  transportUrl: string;
  manifest: Manifest;
  builtin?: boolean;
  enabled: boolean;
}
