import type { MetaDetail, Stream } from '../addons/types';
import { settingsStore } from '../store/settings';

export interface PlayRequest {
  stream: Stream;
  meta: MetaDetail;
  videoId: string;
  label?: string;
  addonName?: string;
}

const KEY = 'watchhub.playing';

export function setPlayRequest(req: PlayRequest) {
  sessionStorage.setItem(KEY, JSON.stringify(req));
}

export function getPlayRequest(): PlayRequest | null {
  try {
    return JSON.parse(sessionStorage.getItem(KEY) ?? 'null');
  } catch {
    return null;
  }
}

export type PlaybackSource =
  | { kind: 'video'; url: string; hls: boolean }
  | { kind: 'youtube'; id: string }
  | { kind: 'external'; url: string };

export function magnetOf(stream: Stream): string | undefined {
  if (!stream.infoHash) return undefined;
  const trackers = (stream.sources ?? [])
    .filter((s) => s.startsWith('tracker:'))
    .map((s) => `&tr=${encodeURIComponent(s.slice(8))}`)
    .join('');
  return `magnet:?xt=urn:btih:${stream.infoHash}${trackers}`;
}

/** Resolve a Stremio stream object to something the player can handle. */
export function resolveSource(stream: Stream): PlaybackSource | null {
  if (stream.ytId) return { kind: 'youtube', id: stream.ytId };
  if (stream.url) {
    if (stream.url.startsWith('magnet:')) return { kind: 'external', url: stream.url };
    return { kind: 'video', url: stream.url, hls: /\.m3u8($|\?)/i.test(stream.url) };
  }
  if (stream.infoHash) {
    const server = settingsStore.get().streamingServerUrl.replace(/\/+$/, '');
    const idx = typeof stream.fileIdx === 'number' ? stream.fileIdx : -1;
    return { kind: 'video', url: `${server}/${encodeURIComponent(stream.infoHash)}/${idx}`, hls: false };
  }
  if (stream.externalUrl) return { kind: 'external', url: stream.externalUrl };
  return null;
}

/** Converts SRT subtitles to WebVTT so <track> can load them. */
export function srtToVtt(text: string): string {
  if (text.trimStart().startsWith('WEBVTT')) return text;
  const body = text
    .replace(/\r+/g, '')
    .replace(/^﻿/, '')
    .replace(/(\d{2}:\d{2}:\d{2}),(\d{3})/g, '$1.$2');
  return 'WEBVTT\n\n' + body;
}
