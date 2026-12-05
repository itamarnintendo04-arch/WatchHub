import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { discoverCatalogs, fetchCatalog, useAddons } from '../addons/registry';
import { catalogGenres, catalogRequires, catalogSupports } from '../addons/client';
import type { MetaPreview } from '../addons/types';
import MetaCard from '../components/MetaCard';
import { Message, Spinner, TmdbKeyNotice } from '../components/Notice';
import { useT } from '../i18n';

export default function Discover() {
  const t = useT();
  const addons = useAddons();
  const navigate = useNavigate();
  const params = useParams();
  const [qs] = useSearchParams();
  const all = useMemo(() => discoverCatalogs(addons.filter((a) => a.enabled)), [addons]);

  const types = [...new Set(all.map((c) => c.catalog.type))];
  const type = params.type && types.includes(params.type) ? params.type : types[0];
  const ofType = all.filter((c) => c.catalog.type === type);
  const current =
    ofType.find((c) => c.addon.transportUrl === qs.get('addon') && c.catalog.id === qs.get('catalog')) ??
    ofType.find((c) => c.catalog.id === qs.get('catalog')) ??
    ofType[0];
  const genres = current ? catalogGenres(current.catalog) : [];
  const genreRequired = current ? catalogRequires(current.catalog).includes('genre') : false;
  const genre = qs.get('genre') && genres.includes(qs.get('genre')!) ? qs.get('genre')! : genreRequired ? genres[0] : '';

  const [metas, setMetas] = useState<MetaPreview[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(false);

  const go = (next: { type?: string; addon?: string; catalog?: string; genre?: string }) => {
    const nt = next.type ?? type;
    const sp = new URLSearchParams();
    const addon = next.addon ?? (next.type ? undefined : current?.addon.transportUrl);
    const catalog = next.catalog ?? (next.type ? undefined : current?.catalog.id);
    if (addon) sp.set('addon', addon);
    if (catalog) sp.set('catalog', catalog);
    const g = next.genre ?? (next.catalog || next.type ? '' : genre);
    if (g) sp.set('genre', g);
    navigate(`/discover/${encodeURIComponent(nt ?? '')}?${sp}`, { replace: true });
  };

  const load = (skip: number) => {
    if (!current) return;
    setLoading(true);
    setError(null);
    const extra: Record<string, string | number> = {};
    if (genre) extra.genre = genre;
    if (skip && catalogSupports(current.catalog, 'skip')) extra.skip = skip;
    fetchCatalog(current, extra)
      .then((res) => {
        setMetas((prev) => {
          const merged = skip ? [...prev, ...res] : res;
          const seen = new Set<string>();
          return merged.filter((m) => !seen.has(m.id) && seen.add(m.id));
        });
        setHasMore(catalogSupports(current.catalog, 'skip') && res.length > 0);
      })
      .catch((e) => setError(String(e?.message ?? e)))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    setMetas([]);
    load(0);
  }, [current?.key, genre]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="page">
      <TmdbKeyNotice />
      <div className="filters">
        <label>
          {t('type')}
          <select value={type ?? ''} onChange={(e) => go({ type: e.target.value })}>
            {types.map((ty) => (
              <option key={ty} value={ty}>
                {t(ty)}
              </option>
            ))}
          </select>
        </label>
        <label>
          {t('catalog')}
          <select
            value={current?.key ?? ''}
            onChange={(e) => {
              const c = ofType.find((x) => x.key === e.target.value);
              if (c) go({ addon: c.addon.transportUrl, catalog: c.catalog.id });
            }}
          >
            {ofType.map((c) => (
              <option key={c.key} value={c.key}>
                {c.catalog.name ?? c.catalog.id} ({c.addon.manifest.name})
              </option>
            ))}
          </select>
        </label>
        {genres.length > 0 && (
          <label>
            {t('genre')}
            <select value={genre} onChange={(e) => go({ genre: e.target.value })}>
              {!genreRequired && <option value="">{t('all')}</option>}
              {genres.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      {error && <Message tone="error">{error}</Message>}
      <div className="grid">
        {metas.map((m) => (
          <MetaCard key={m.id} meta={m} addonUrl={current?.addon.transportUrl} />
        ))}
      </div>
      {loading && <Spinner />}
      {!loading && !error && current && metas.length === 0 && <Message>{t('noResults')}</Message>}
      {!loading && hasMore && (
        <div className="center">
          <button className="btn" onClick={() => load(metas.length)}>
            {t('loadMore')}
          </button>
        </div>
      )}
    </div>
  );
}
