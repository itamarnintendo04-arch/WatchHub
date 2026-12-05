import { Link } from 'react-router-dom';
import type { MetaPreview } from '../addons/types';

export function detailHref(meta: Pick<MetaPreview, 'type' | 'id'>, addonUrl?: string) {
  const q = addonUrl ? `?addon=${encodeURIComponent(addonUrl)}` : '';
  return `/detail/${encodeURIComponent(meta.type)}/${encodeURIComponent(meta.id)}${q}`;
}

export default function MetaCard({
  meta,
  addonUrl,
  progress,
  subtitle,
}: {
  meta: MetaPreview;
  addonUrl?: string;
  progress?: number;
  subtitle?: string;
}) {
  const shape = meta.posterShape === 'landscape' ? 'landscape' : meta.posterShape === 'square' ? 'square' : 'poster';
  return (
    <Link to={detailHref(meta, addonUrl)} className={`card shape-${shape}`} title={meta.name}>
      <div className="card-poster">
        {meta.poster ? (
          <img src={meta.poster} alt={meta.name} loading="lazy" onError={(e) => (e.currentTarget.style.display = 'none')} />
        ) : null}
        <div className="card-fallback">{meta.name}</div>
        {meta.imdbRating ? <span className="card-rating">★ {meta.imdbRating}</span> : null}
        {progress !== undefined ? (
          <div className="card-progress">
            <div style={{ width: `${Math.min(100, Math.max(0, progress * 100))}%` }} />
          </div>
        ) : null}
      </div>
      <div className="card-title">{meta.name}</div>
      <div className="card-sub">{subtitle ?? meta.releaseInfo ?? ''}</div>
    </Link>
  );
}
