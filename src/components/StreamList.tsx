import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { fetchStreams, type StreamGroup } from '../addons/registry';
import type { MetaDetail, Stream } from '../addons/types';
import { useT } from '../i18n';
import { magnetOf, resolveSource, setPlayRequest } from '../utils/playback';
import { Message, Spinner } from './Notice';

export default function StreamList({
  meta,
  type,
  videoId,
  label,
}: {
  meta: MetaDetail;
  type: string;
  videoId: string;
  label?: string;
}) {
  const t = useT();
  const navigate = useNavigate();
  const [groups, setGroups] = useState<StreamGroup[] | null>(null);

  useEffect(() => {
    setGroups(null);
    return fetchStreams(type, videoId, setGroups);
  }, [type, videoId]);

  const open = (stream: Stream, addonName: string) => {
    const src = resolveSource(stream);
    if (src?.kind === 'external') {
      window.open(src.url, '_blank', 'noopener');
      return;
    }
    setPlayRequest({ stream, meta, videoId, label, addonName });
    navigate('/player');
  };

  if (groups === null) return <Spinner />;
  if (groups.length === 0) return <Message>{t('noStreamAddons')}</Message>;
  const loading = groups.some((g) => g.loading);
  const total = groups.reduce((n, g) => n + g.streams.length, 0);

  return (
    <div className="streams">
      {groups
        .filter((g) => g.streams.length > 0)
        .map((g) => (
          <div key={g.addon.transportUrl} className="stream-group">
            <h3>{g.addon.manifest.name}</h3>
            {g.streams.map((s, i) => (
              <button key={i} className="stream" onClick={() => open(s, g.addon.manifest.name)}>
                <span className="stream-name">{s.name ?? g.addon.manifest.name}</span>
                <span className="stream-title">{s.title ?? s.description ?? ''}</span>
                {s.infoHash && (
                  <a
                    className="stream-magnet"
                    href={magnetOf(s)}
                    onClick={(e) => e.stopPropagation()}
                    title="magnet"
                    tabIndex={-1}
                  >
                    🧲
                  </a>
                )}
              </button>
            ))}
          </div>
        ))}
      {loading && <Spinner />}
      {!loading && total === 0 && <Message>{t('noStreams')}</Message>}
      {groups
        .filter((g) => g.error)
        .map((g) => (
          <div key={g.addon.transportUrl} className="stream-error">
            {g.addon.manifest.name}: {g.error}
          </div>
        ))}
    </div>
  );
}
