import { useEffect, useMemo, useRef, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import Hls from 'hls.js';
import { fetchSubtitles } from '../addons/registry';
import type { Subtitle } from '../addons/types';
import { useT } from '../i18n';
import { libraryStore, saveProgress } from '../store/library';
import { useSettings } from '../store/settings';
import { getPlayRequest, magnetOf, resolveSource, srtToVtt } from '../utils/playback';

type Sub = Subtitle & { addonName?: string };

export default function Player() {
  const t = useT();
  const navigate = useNavigate();
  const req = useMemo(getPlayRequest, []);
  const settings = useSettings();
  const videoRef = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState(false);
  const [subs, setSubs] = useState<Sub[]>([]);
  const [subId, setSubId] = useState('');
  const [subUrl, setSubUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const source = req ? resolveSource(req.stream) : null;

  // attach source (HLS through hls.js where needed)
  useEffect(() => {
    const video = videoRef.current;
    if (!video || source?.kind !== 'video') return;
    setError(false);
    let hls: Hls | null = null;
    if (source.hls && !video.canPlayType('application/vnd.apple.mpegurl') && Hls.isSupported()) {
      hls = new Hls();
      hls.loadSource(source.url);
      hls.attachMedia(video);
      hls.on(Hls.Events.ERROR, (_e, data) => data.fatal && setError(true));
    } else {
      video.src = source.url;
    }
    // resume
    const saved = req && libraryStore.get()[req.meta.id]?.progress;
    if (saved && saved.videoId === req!.videoId && saved.time > 10) {
      video.addEventListener('loadedmetadata', () => (video.currentTime = saved.time), { once: true });
    }
    video.play().catch(() => {});
    return () => hls?.destroy();
  }, [source?.kind === 'video' ? source.url : null]); // eslint-disable-line react-hooks/exhaustive-deps

  // save progress every few seconds
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !req) return;
    let last = 0;
    const onTime = () => {
      if (Date.now() - last < 5000 || !video.duration) return;
      last = Date.now();
      saveProgress(req.meta, req.videoId, video.currentTime, video.duration, req.label);
    };
    video.addEventListener('timeupdate', onTime);
    return () => video.removeEventListener('timeupdate', onTime);
  }, [req]);

  // subtitles: from the stream itself + every subtitles addon
  useEffect(() => {
    if (!req) return;
    const own: Sub[] = req.stream.subtitles ?? [];
    setSubs(own);
    const extra: Record<string, string> = {};
    if (req.stream.behaviorHints?.filename) extra.filename = req.stream.behaviorHints.filename;
    fetchSubtitles(req.meta.type, req.videoId, extra).then((found) => {
      const all = [...own, ...found];
      setSubs(all);
      const preferred = all.find((s) => s.lang === settings.subtitleLanguage);
      if (preferred) setSubId(preferred.id + preferred.url);
    });
  }, [req]); // eslint-disable-line react-hooks/exhaustive-deps

  // download selected subtitle, convert to VTT, expose as blob URL
  useEffect(() => {
    const sub = subs.find((s) => s.id + s.url === subId);
    if (!sub) {
      setSubUrl(null);
      return;
    }
    let url: string | null = null;
    fetch(sub.url)
      .then((r) => r.text())
      .then((text) => {
        url = URL.createObjectURL(new Blob([srtToVtt(text)], { type: 'text/vtt' }));
        setSubUrl(url);
      })
      .catch(() => setSubUrl(null));
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [subId, subs]);

  useEffect(() => {
    const tracks = videoRef.current?.textTracks;
    if (tracks && tracks.length) tracks[0].mode = 'showing';
  }, [subUrl]);

  if (!req || !source) return <Navigate to="/" replace />;

  const directUrl = source.kind === 'video' ? source.url : source.kind === 'external' ? source.url : undefined;
  const copy = () => {
    const link = directUrl ?? magnetOf(req.stream);
    if (link) navigator.clipboard?.writeText(link).then(() => setCopied(true));
  };

  return (
    <div className="player" data-nav-ignore>
      <div className="player-top">
        <button className="btn btn-ghost" onClick={() => navigate(-1)}>
          ‹ {t('back')}
        </button>
        <div className="player-title">
          {req.meta.name} {req.label ? `· ${req.label}` : ''}
          <small>{req.addonName}</small>
        </div>
        {subs.length > 0 && (
          <select value={subId} onChange={(e) => setSubId(e.target.value)} title={t('subtitles')}>
            <option value="">
              {t('subtitles')}: {t('off')}
            </option>
            {subs.map((s, i) => (
              <option key={s.id + s.url + i} value={s.id + s.url}>
                {s.lang} {s.addonName ? `(${s.addonName})` : ''}
              </option>
            ))}
          </select>
        )}
        <button className="btn btn-ghost" onClick={copy}>
          {copied ? t('copied') : t('copyLink')}
        </button>
        {directUrl && (
          <a className="btn btn-ghost" href={directUrl} target="_blank" rel="noreferrer">
            {t('openExternal')}
          </a>
        )}
      </div>

      {source.kind === 'youtube' ? (
        <iframe
          className="player-video"
          src={`https://www.youtube.com/embed/${source.id}?autoplay=1`}
          allow="autoplay; encrypted-media; fullscreen"
          allowFullScreen
          title={req.meta.name}
        />
      ) : (
        <video
          ref={videoRef}
          className="player-video"
          controls
          autoPlay
          playsInline
          onError={() => setError(true)}
        >
          {subUrl && <track kind="subtitles" src={subUrl} default label="sub" />}
        </video>
      )}

      {(error || req.stream.behaviorHints?.notWebReady || req.stream.infoHash) && (
        <div className="player-notes">
          {error && <div className="message message-error">{t('playbackError')}</div>}
          {!error && req.stream.behaviorHints?.notWebReady && <div className="message message-warn">{t('notWebReady')}</div>}
          {req.stream.infoHash && <div className="message">{t('torrentNeedsServer')}</div>}
        </div>
      )}
    </div>
  );
}
