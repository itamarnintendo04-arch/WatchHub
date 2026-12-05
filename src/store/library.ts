import { createStore } from './persist';
import type { MetaPreview } from '../addons/types';

export interface LibraryItem {
  meta: MetaPreview;
  addedAt: number;
  /** last local change – used to merge with other devices */
  updatedAt?: number;
  inLibrary: boolean;
  /** continue-watching state */
  progress?: {
    videoId: string;
    time: number;
    duration: number;
    updatedAt: number;
    label?: string;
  };
}

type Library = Record<string, LibraryItem>;

export const libraryStore = createStore<Library>('watchhub.library', {});
export const useLibrary = () => libraryStore.use();

const pick = (m: MetaPreview): MetaPreview => ({
  id: m.id,
  type: m.type,
  name: m.name,
  poster: m.poster,
  posterShape: m.posterShape,
  background: m.background,
  releaseInfo: m.releaseInfo,
  imdbRating: m.imdbRating,
});

export function toggleLibrary(meta: MetaPreview) {
  libraryStore.set((lib) => {
    const cur = lib[meta.id];
    return {
      ...lib,
      [meta.id]: {
        ...(cur ?? { addedAt: Date.now() }),
        meta: pick(meta),
        inLibrary: !cur?.inLibrary,
        updatedAt: Date.now(),
      },
    };
  });
}

export function saveProgress(meta: MetaPreview, videoId: string, time: number, duration: number, label?: string) {
  libraryStore.set((lib) => {
    const cur = lib[meta.id];
    const finished = duration > 0 && time / duration > 0.92;
    return {
      ...lib,
      [meta.id]: {
        addedAt: cur?.addedAt ?? Date.now(),
        inLibrary: cur?.inLibrary ?? false,
        meta: pick(meta),
        updatedAt: Date.now(),
        progress: finished ? undefined : { videoId, time, duration, updatedAt: Date.now(), label },
      },
    };
  });
}

export function removeProgress(id: string) {
  libraryStore.set((lib) => {
    const cur = lib[id];
    if (!cur) return lib;
    return { ...lib, [id]: { ...cur, progress: undefined, updatedAt: Date.now() } };
  });
}
