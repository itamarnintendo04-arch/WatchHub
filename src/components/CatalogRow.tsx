import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { fetchCatalog, type CatalogRef } from '../addons/registry';
import type { MetaPreview } from '../addons/types';
import { useT } from '../i18n';
import MetaCard from './MetaCard';

export default function CatalogRow({ cref }: { cref: CatalogRef }) {
  const t = useT();
  const [metas, setMetas] = useState<MetaPreview[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    setMetas(null);
    setError(null);
    fetchCatalog(cref)
      .then((m) => alive && setMetas(m))
      .catch((e) => alive && setError(String(e?.message ?? e)));
    return () => {
      alive = false;
    };
  }, [cref.key, cref.addon.manifest]); // eslint-disable-line react-hooks/exhaustive-deps

  if (error || (metas && metas.length === 0)) return null;
  const title = `${cref.catalog.name ?? cref.catalog.id} – ${t(cref.catalog.type)}`;
  const discoverHref = `/discover/${encodeURIComponent(cref.catalog.type)}?addon=${encodeURIComponent(
    cref.addon.transportUrl,
  )}&catalog=${encodeURIComponent(cref.catalog.id)}`;
  return (
    <section className="row">
      <div className="row-head">
        <h2>{title}</h2>
        <span className="row-addon">{cref.addon.manifest.name}</span>
        <Link to={discoverHref} className="row-more">
          {t('seeAll')} ›
        </Link>
      </div>
      <div className="row-items">
        {metas === null
          ? Array.from({ length: 8 }, (_, i) => <div key={i} className="card skeleton" />)
          : metas.slice(0, 20).map((m) => <MetaCard key={m.id} meta={m} addonUrl={cref.addon.transportUrl} />)}
      </div>
    </section>
  );
}
