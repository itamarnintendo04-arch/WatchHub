import { createStore } from './persist';

export type UiLanguage = 'he' | 'en';

export interface Settings {
  tmdbApiKey: string;
  uiLanguage: UiLanguage;
  /** Stremio-compatible streaming server, needed to play torrent (infoHash) streams. */
  streamingServerUrl: string;
  /** Preferred subtitle language (ISO 639-2, as used by addons: heb, eng ...) */
  subtitleLanguage: string;
  subtitleSize: 'small' | 'medium' | 'large';
}

export const settingsStore = createStore<Settings>('watchhub.settings', {
  tmdbApiKey: import.meta.env.VITE_TMDB_API_KEY ?? '',
  uiLanguage: 'he',
  streamingServerUrl: 'http://127.0.0.1:11470',
  subtitleLanguage: 'heb',
  subtitleSize: 'medium',
});

export const useSettings = () => settingsStore.use();

export function tmdbLanguage(): string {
  return settingsStore.get().uiLanguage === 'he' ? 'he-IL' : 'en-US';
}
