import { useEffect, useMemo, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { fetchMeta } from '../addons/registry';
import type { MetaDetail, Video } from '../addons/types';
import { Message, Spinner } from '../components/Notice';
import StreamList from '../components/StreamList';
import { useT } from '../i18n';
import { toggleLibrary, useLibrary } from '../store/library';

export default function Detail() {
  const t = useT();
  const { type = 'movie', id = '' } = useParams();
  const [qs, setQs] = useSearchParams();
  const preferred = qs.get('addon') ?? undefined;
  const [meta, setMeta] = useState<MetaDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [trailer, setTrailer] = useState<string | null>(null);
  const library = useLibrary();

  useEffect(() => {
    let alive = true;
    setMeta(null);
    setError(null);
    fetchMeta(type, id, preferred)
      .then(({ meta }) => alive && setMeta(meta))
      .catch((e) => alive && setError(e?.message === 'TMDB_KEY_MISSING' ? t('tmdbMissing') : String(e?.message ?? e)));
    return () => {
      alive = false;
    };
  }, [type, id, preferred]); // eslint-disable-line react-hooks/exhaustive-deps

  const videos = meta?.videos ?? [];
  const isSeries = videos.length > 0 && type !== 'movie';
  const seasons = useMemo(() => {
    const s = [...new Set(videos.map((v) => v.season ?? 0))];
    return s.sort((a, b) => (a === 0 ? 1 : b === 0 ? -1 : a - b));
  }, [videos]);

  const libItem = meta ? library[meta.id] ?? library[id] : undefined;
  const progress = libItem?.progress;
  const seasonParam = qs.get('season');
  const season = seasonParam !== null ? Number(seasonParam) : (progress && videos.find((v) => v.id === progress.videoId)?.season) ?? seasons[0];
  const selectedVideoId = qs.get('video');
  const selectedVideo = videos.find((v) => v.id === selectedVideoId);

  const setParam = (k: string, v: string | null) => {
    const next = new URLSearchParams(qs);
    if (v === null) next.delete(k);
    else next.set(k, v);
    setQs(next, { replace: k === 'season' });
  };

  if (error) return <div className="page"><Message tone="error">{error}</Message></div>;
  if (!meta) return <Spinner />;

  const episodeLabel = (v: Video) =>
    v.season !== undefined && v.episode !== undefined ? `S${v.season}E${v.episode}` : v.title ?? v.name ?? v.id;
  const movieVideoId = meta.behaviorHints?.defaultVideoId ?? meta.id;
  const inLib = !!libItem?.inLibrary;

  return (
    <div className="detail">
      {meta.background && <div className="detail-bg" style={{ backgroundImage: `url("${meta.background}")` }} />}
      <div className="detail-inner">
        <div className="detail-info">
          {meta.logo ? <img className="detail-logo" src={meta.logo} alt={meta.name} /> : <h1>{meta.name}</h1>}
          <div className="detail-facts">
            {meta.releaseInfo && <span>{meta.releaseInfo}</span>}
            {meta.runtime && <span>{meta.runtime}</span>}
            {meta.imdbRating && <span className="rating">★ {meta.imdbRating}</span>}
          </div>
          {meta.genres && meta.genres.length > 0 && (
            <div className="chips">
              {meta.genres.map((g) => (
                <Link key={g} className="chip" to={`/discover/${type}?genre=${encodeURIComponent(g)}`}>
                  {g}
                </Link>
              ))}
            </div>
          )}
          {meta.description && <p className="detail-desc">{meta.description}</p>}
          {meta.director && meta.director.length > 0 && (
            <p className="detail-credits">
              <b>{t('director')}:</b> {meta.director.join(', ')}
            </p>
          )}
          {meta.cast && meta.cast.length > 0 && (
            <p className="detail-credits">
              <b>{t('cast')}:</b> {meta.cast.join(', ')}
            </p>
          )}
          <div className="actions">
            <button className="btn" onClick={() => toggleLibrary(meta)}>
              {inLib ? `✓ ${t('inLibrary')}` : `+ ${t('addToLibrary')}`}
            </button>
            {meta.trailers && meta.trailers.length > 0 && (
              <button className="btn btn-ghost" onClick={() => setTrailer(meta.trailers![0].source)}>
                ▶ {t('trailer')}
              </button>
            )}
            {progress && isSeries && (
              <button className="btn btn-ghost" onClick={() => setParam('video', progress.videoId)}>
                {t('resume')} {progress.label}
              </button>
            )}
          </div>
        </div>

        <div className="detail-side">
          {isSeries ? (
            selectedVideo ? (
              <>
                <button className="btn btn-ghost btn-small" onClick={() => setParam('video', null)}>
                  ‹ {t('back')}
                </button>
                <h3 className="side-title">
                  {episodeLabel(selectedVideo)} {selectedVideo.title ?? selectedVideo.name ?? ''}
                </h3>
                <StreamList
                  meta={meta}
                  type={type}
                  videoId={selectedVideo.id}
                  label={episodeLabel(selectedVideo)}
                />
              </>
            ) : (
              <>
                <select className="season-select" value={season} onChange={(e) => setParam('season', e.target.value)}>
                  {seasons.map((s) => (
                    <option key={s} value={s}>
                      {s === 0 ? t('specials') : `${t('season')} ${s}`}
                    </option>
                  ))}
                </select>
                <div className="episodes">
                  {videos
                    .filter((v) => (v.season ?? 0) === season)
                    .sort((a, b) => (a.episode ?? 0) - (b.episode ?? 0))
                    .map((v) => {
                      const upcoming = v.released && new Date(v.released) > new Date();
                      return (
                        <button
                          key={v.id}
                          className={`episode ${progress?.videoId === v.id ? 'current' : ''}`}
                          onClick={() => setParam('video', v.id)}
                        >
                          {v.thumbnail && <img src={v.thumbnail} alt="" loading="lazy" />}
                          <div>
                            <div className="episode-title">
                              {v.episode !== undefined ? `${v.episode}. ` : ''}
                              {v.title ?? v.name ?? ''}
                            </div>
                            {v.released && (
                              <div className={`episode-date ${upcoming ? 'upcoming' : ''}`}>
                                {new Date(v.released).toLocaleDateString()}
                              </div>
                            )}
                          </div>
                        </button>
                      );
                    })}
                </div>
              </>
            )
          ) : (
            <>
              <h3 className="side-title">{t('streams')}</h3>
              <StreamList meta={meta} type={type} videoId={movieVideoId} />
            </>
          )}
        </div>
      </div>

      {trailer && (
        <div className="modal" onClick={() => setTrailer(null)}>
          <iframe
            src={`https://www.youtube.com/embed/${trailer}?autoplay=1`}
            allow="autoplay; encrypted-media; fullscreen"
            allowFullScreen
            title="trailer"
          />
        </div>
      )}
    </div>
  );
}
