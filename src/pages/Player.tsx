import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import Hls from 'hls.js';
import { fetchSubtitles } from '../addons/registry';
import type { Subtitle } from '../addons/types';
import Icon from '../components/Icons';
import { useT } from '../i18n';
import { libraryStore, saveProgress } from '../store/library';
import { settingsStore, useSettings } from '../store/settings';
import { getPlayRequest, magnetOf, resolveSource } from '../utils/playback';
import { cuesAt, decodeSubtitle, langName, parseSubtitles, type Cue } from '../utils/subtitles';

type Sub = Subtitle & { addonName?: string };
type Menu = null | 'audio' | 'subs';
interface AudioOption {
  label: string;
  lang?: string;
}
/** Where audio tracks come from: hls.js, the browser's native AudioTrackList, or nowhere. */
type AudioMode = 'hls' | 'native' | 'none';

// Not in TS's DOM lib everywhere: Safari / Electron (with the AudioVideoTracks blink feature).
interface NativeAudioTrack {
  enabled: boolean;
  label: string;
  language: string;
}
interface NativeAudioTrackList extends EventTarget {
  length: number;
  [i: number]: NativeAudioTrack;
}
const nativeAudio = (v: HTMLVideoElement) => (v as unknown as { audioTracks?: NativeAudioTrackList }).audioTracks;

const fmt = (s: number) => {
  if (!isFinite(s) || s < 0) s = 0;
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = Math.floor(s % 60);
  return (h ? `${h}:${String(m).padStart(2, '0')}` : `${m}`) + `:${String(sec).padStart(2, '0')}`;
};

const subKey = (s: Sub) => `${s.id}|${s.url}`;
const SUB_SCALE = { small: 0.8, medium: 1, large: 1.3 } as const;

export default function Player() {
  const t = useT();
  const navigate = useNavigate();
  const req = useMemo(getPlayRequest, []);
  const settings = useSettings();
  const ui = settings.uiLanguage;
  const source = req ? resolveSource(req.stream) : null;

  const rootRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const hlsRef = useRef<Hls | null>(null);
  const playBtnRef = useRef<HTMLButtonElement>(null);

  const [playing, setPlaying] = useState(false);
  const [buffering, setBuffering] = useState(true);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(1);
  const [muted, setMuted] = useState(false);
  const [error, setError] = useState(false);
  const [controls, setControls] = useState(true);
  const [menu, setMenu] = useState<Menu>(null);
  const [fullscreen, setFullscreen] = useState(false);
  const [copied, setCopied] = useState(false);

  const [audioMode, setAudioMode] = useState<AudioMode>('none');
  const [audioTracks, setAudioTracks] = useState<AudioOption[]>([]);
  const [audioIdx, setAudioIdx] = useState(0);

  const [subs, setSubs] = useState<Sub[]>([]);
  const [subSel, setSubSel] = useState('');
  const [cues, setCues] = useState<Cue[]>([]);
  const [subLines, setSubLines] = useState<string[]>([]);
  const [subDelay, setSubDelay] = useState(0);
  const [subError, setSubError] = useState(false);

  // ---------- controls visibility ----------
  const hideTimer = useRef<ReturnType<typeof setTimeout>>();
  const poke = useCallback(() => {
    setControls(true);
    clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => {
      if (videoRef.current && !videoRef.current.paused) setControls(false);
    }, 3500);
  }, []);
  useEffect(() => {
    if (menu || !playing) {
      clearTimeout(hideTimer.current);
      setControls(true);
    } else poke();
  }, [menu, playing, poke]);

  // ---------- source ----------
  useEffect(() => {
    const video = videoRef.current;
    if (!video || source?.kind !== 'video') return;
    setError(false);
    let hls: Hls | null = null;

    const readNativeAudio = () => {
      const list = nativeAudio(video);
      if (!list || hls) return;
      const opts: AudioOption[] = [];
      let current = 0;
      for (let i = 0; i < list.length; i++) {
        opts.push({ label: list[i].label, lang: list[i].language });
        if (list[i].enabled) current = i;
      }
      setAudioMode('native');
      setAudioTracks(opts);
      setAudioIdx(current);
    };

    // Prefer hls.js wherever MSE exists: it exposes audio tracks. Native HLS (iOS Safari) is the fallback
    // and exposes them through video.audioTracks instead.
    if (source.hls && Hls.isSupported()) {
      hls = new Hls();
      hlsRef.current = hls;
      hls.loadSource(source.url);
      hls.attachMedia(video);
      const readHlsAudio = () => {
        setAudioMode('hls');
        setAudioTracks(hls!.audioTracks.map((a) => ({ label: a.name, lang: a.lang })));
        setAudioIdx(Math.max(0, hls!.audioTrack));
      };
      hls.on(Hls.Events.MANIFEST_PARSED, readHlsAudio);
      hls.on(Hls.Events.AUDIO_TRACKS_UPDATED, readHlsAudio);
      hls.on(Hls.Events.AUDIO_TRACK_SWITCHED, (_e, d) => setAudioIdx(d.id));
      hls.on(Hls.Events.ERROR, (_e, data) => data.fatal && setError(true));
    } else {
      video.src = source.url;
      const list = nativeAudio(video);
      list?.addEventListener('addtrack', readNativeAudio);
      list?.addEventListener('removetrack', readNativeAudio);
      video.addEventListener('loadedmetadata', readNativeAudio);
    }

    const saved = req && libraryStore.get()[req.meta.id]?.progress;
    if (saved && saved.videoId === req!.videoId && saved.time > 10) {
      video.addEventListener('loadedmetadata', () => (video.currentTime = saved.time), { once: true });
    }
    video.play().catch(() => setPlaying(false));
    return () => {
      hls?.destroy();
      hlsRef.current = null;
      video.removeEventListener('loadedmetadata', readNativeAudio);
    };
  }, [source?.kind === 'video' ? source.url : null]); // eslint-disable-line react-hooks/exhaustive-deps

  const selectAudio = (i: number) => {
    const video = videoRef.current;
    if (audioMode === 'hls' && hlsRef.current) hlsRef.current.audioTrack = i;
    else if (audioMode === 'native' && video) {
      const list = nativeAudio(video);
      if (list) for (let k = 0; k < list.length; k++) list[k].enabled = k === i;
    }
    setAudioIdx(i);
    setMenu(null);
  };

  // ---------- progress ----------
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !req) return;
    let last = 0;
    const onTime = () => {
      setTime(video.currentTime);
      if (Date.now() - last < 5000 || !video.duration) return;
      last = Date.now();
      saveProgress(req.meta, req.videoId, video.currentTime, video.duration, req.label);
    };
    const onPause = () => {
      setPlaying(false);
      if (video.duration) saveProgress(req.meta, req.videoId, video.currentTime, video.duration, req.label);
    };
    const handlers: [string, () => void][] = [
      ['timeupdate', onTime],
      ['durationchange', () => setDuration(video.duration)],
      ['play', () => setPlaying(true)],
      ['pause', onPause],
      ['waiting', () => setBuffering(true)],
      ['playing', () => setBuffering(false)],
      ['canplay', () => setBuffering(false)],
      ['volumechange', () => (setVolume(video.volume), setMuted(video.muted))],
    ];
    handlers.forEach(([e, h]) => video.addEventListener(e, h));
    return () => handlers.forEach(([e, h]) => video.removeEventListener(e, h));
  }, [req]);

  // ---------- subtitles (from the stream + every subtitles addon) ----------
  useEffect(() => {
    if (!req) return;
    const own: Sub[] = (req.stream.subtitles ?? []).map((s) => ({ ...s, addonName: req.addonName }));
    setSubs(own);
    const extra: Record<string, string> = {};
    if (req.stream.behaviorHints?.filename) extra.filename = req.stream.behaviorHints.filename;
    fetchSubtitles(req.meta.type, req.videoId, extra).then((found) => {
      const all = [...own, ...found];
      setSubs(all);
      const preferred = all.find((s) => s.lang === settingsStore.get().subtitleLanguage);
      if (preferred) setSubSel((cur) => cur || subKey(preferred));
    });
  }, [req]);

  useEffect(() => {
    const sub = subs.find((s) => subKey(s) === subSel);
    setCues([]);
    setSubLines([]);
    setSubError(false);
    if (!sub) return;
    let alive = true;
    fetch(sub.url)
      .then((r) => {
        if (!r.ok) throw new Error(String(r.status));
        return r.arrayBuffer();
      })
      .then((buf) => alive && setCues(parseSubtitles(decodeSubtitle(buf, sub.lang))))
      .catch(() => alive && setSubError(true));
    return () => {
      alive = false;
    };
  }, [subSel, subs]);

  // render active cue(s) every frame – overlay instead of <track> so we control the look
  useEffect(() => {
    if (!cues.length) return;
    let raf = 0;
    let lastKey = '';
    const tick = () => {
      const v = videoRef.current;
      if (v) {
        const lines = cuesAt(cues, v.currentTime - subDelay);
        const key = lines.join('\n');
        if (key !== lastKey) {
          lastKey = key;
          setSubLines(lines);
        }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [cues, subDelay]);

  // ---------- fullscreen ----------
  useEffect(() => {
    const onFs = () => setFullscreen(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);
  const canFullscreen = typeof document !== 'undefined' && !!document.documentElement.requestFullscreen;
  const toggleFullscreen = () => {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    else rootRef.current?.requestFullscreen?.().catch(() => {});
  };

  // ---------- actions ----------
  const togglePlay = () => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) v.play().catch(() => {});
    else v.pause();
  };
  const seekBy = (d: number) => {
    const v = videoRef.current;
    if (v) v.currentTime = Math.max(0, Math.min((v.duration || Infinity) - 0.5, v.currentTime + d));
    poke();
  };
  const close = () => {
    if (menu) setMenu(null);
    else if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    else navigate(-1);
  };

  // keyboard / TV remote
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      poke();
      const el = document.activeElement as HTMLElement | null;
      const onControl = !!el && el !== document.body && rootRef.current?.contains(el) && el.tagName !== 'VIDEO';
      const inMenu = !!el?.closest('.pmenu');
      switch (e.key) {
        case 'Escape':
        case 'Backspace':
        case 'GoBack':
        case 'BrowserBack':
          if (el?.tagName === 'INPUT' && e.key === 'Backspace') return;
          e.preventDefault();
          close();
          return;
        case ' ':
        case 'k':
        case 'MediaPlayPause':
          if (onControl && e.key === ' ') return; // let the focused button handle it
          e.preventDefault();
          togglePlay();
          return;
        case 'MediaPlay':
          videoRef.current?.play();
          return;
        case 'MediaPause':
          videoRef.current?.pause();
          return;
        case 'MediaFastForward':
          seekBy(30);
          return;
        case 'MediaRewind':
          seekBy(-30);
          return;
        case 'f':
          toggleFullscreen();
          return;
        case 'ArrowLeft':
        case 'ArrowRight': {
          if (inMenu) return;
          e.preventDefault();
          if (onControl && el?.tagName !== 'INPUT') {
            const btns = [...rootRef.current!.querySelectorAll<HTMLElement>('.pbar button, .ptop button, .ptop a')];
            const i = btns.indexOf(el!);
            const next = btns[i + (e.key === 'ArrowRight' ? 1 : -1)];
            next?.focus();
          } else seekBy(e.key === 'ArrowRight' ? 10 : -10);
          return;
        }
        case 'ArrowUp':
        case 'ArrowDown': {
          e.preventDefault();
          if (inMenu) {
            const items = [...el!.closest('.pmenu')!.querySelectorAll<HTMLElement>('button')];
            const i = items.indexOf(el!);
            items[Math.max(0, Math.min(items.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1)))]?.focus();
          } else if (!onControl) playBtnRef.current?.focus();
          return;
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }); // re-bind every render: handlers read fresh state

  // focus first item when a menu opens
  useEffect(() => {
    if (menu) rootRef.current?.querySelector<HTMLElement>('.pmenu button.selected, .pmenu button')?.focus();
  }, [menu]);

  if (!req || !source) return <Navigate to="/" replace />;

  const directUrl = source.kind === 'video' || source.kind === 'external' ? source.url : undefined;
  const copy = () => {
    const link = directUrl ?? magnetOf(req.stream);
    if (link) navigator.clipboard?.writeText(link).then(() => setCopied(true));
  };

  const sortedSubs = [...subs].sort((a, b) => {
    const pref = settings.subtitleLanguage;
    return Number(b.lang === pref) - Number(a.lang === pref) || a.lang.localeCompare(b.lang);
  });
  const audioLabel = (a: AudioOption, i: number) =>
    [a.label, a.lang && langName(a.lang, ui) !== a.label ? langName(a.lang, ui) : ''].filter(Boolean).join(' · ') ||
    `${t('track')} ${i + 1}`;

  return (
    <div
      ref={rootRef}
      className={`player ${controls ? 'show-controls' : 'hide-controls'}`}
      onMouseMove={poke}
      onTouchStart={poke}
    >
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
          autoPlay
          playsInline
          onClick={() => (menu ? setMenu(null) : togglePlay())}
          onDoubleClick={toggleFullscreen}
          onError={() => setError(true)}
        />
      )}

      {/* subtitles: white text, small black shadow, no background */}
      {subLines.length > 0 && (
        <div className="psubs" style={{ ['--sub-scale' as string]: SUB_SCALE[settings.subtitleSize ?? 'medium'] }}>
          {subLines.map((l, i) => (
            <div key={i} dir="auto" className="psub-line">
              {l}
            </div>
          ))}
        </div>
      )}

      {buffering && !error && source.kind === 'video' && <div className="pspinner spinner" />}

      <div className="ptop">
        <button className="pbtn" onClick={() => navigate(-1)} aria-label={t('back')}>
          <Icon name="back" />
        </button>
        <div className="player-title">
          {req.meta.name} {req.label ? `· ${req.label}` : ''}
          <small>{req.addonName}</small>
        </div>
        <button className="btn btn-ghost btn-small" onClick={copy}>
          {copied ? t('copied') : t('copyLink')}
        </button>
        {directUrl && (
          <a className="btn btn-ghost btn-small" href={directUrl} target="_blank" rel="noreferrer">
            {t('openExternal')}
          </a>
        )}
      </div>

      {source.kind === 'video' && (
        <div className="pbar" dir="ltr">
          <input
            className="pseek"
            type="range"
            min={0}
            max={duration || 0}
            step={0.1}
            value={Math.min(time, duration || 0)}
            onChange={(e) => {
              if (videoRef.current) videoRef.current.currentTime = Number(e.target.value);
            }}
            style={{ ['--pct' as string]: `${duration ? (time / duration) * 100 : 0}%` }}
            aria-label="seek"
          />
          <div className="prow">
            <button className="pbtn" onClick={() => seekBy(-10)} aria-label={t('rewind')}>
              <Icon name="back10" />
            </button>
            <button ref={playBtnRef} className="pbtn pbtn-main" onClick={togglePlay} aria-label={playing ? t('pause') : t('play')}>
              <Icon name={playing ? 'pause' : 'play'} size={30} />
            </button>
            <button className="pbtn" onClick={() => seekBy(10)} aria-label={t('forward')}>
              <Icon name="fwd10" />
            </button>
            <span className="ptime">
              {fmt(time)} / {fmt(duration)}
            </span>
            <span className="pspacer" />
            <button
              className="pbtn"
              onClick={() => videoRef.current && (videoRef.current.muted = !videoRef.current.muted)}
              aria-label="volume"
            >
              <Icon name={muted || volume === 0 ? 'mute' : 'volume'} />
            </button>
            <input
              className="pvol"
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={muted ? 0 : volume}
              onChange={(e) => {
                const v = videoRef.current;
                if (v) {
                  v.volume = Number(e.target.value);
                  v.muted = v.volume === 0;
                }
              }}
              aria-label="volume"
            />
            <button
              className={`pbtn ${menu === 'audio' ? 'active' : ''}`}
              onClick={() => setMenu(menu === 'audio' ? null : 'audio')}
              aria-label={t('audioTrack')}
              title={t('audioTrack')}
            >
              <Icon name="audio" />
              {audioTracks.length > 1 && <span className="pbadge">{audioTracks.length}</span>}
            </button>
            <button
              className={`pbtn ${menu === 'subs' ? 'active' : ''} ${subSel ? 'on' : ''}`}
              onClick={() => setMenu(menu === 'subs' ? null : 'subs')}
              aria-label={t('subtitles')}
              title={t('subtitles')}
            >
              <Icon name="cc" />
            </button>
            {canFullscreen && (
              <button className="pbtn" onClick={toggleFullscreen} aria-label={t('fullscreen')}>
                <Icon name={fullscreen ? 'exitFullscreen' : 'fullscreen'} />
              </button>
            )}
          </div>
        </div>
      )}

      {menu === 'audio' && (
        <div className="pmenu" dir={ui === 'he' ? 'rtl' : 'ltr'}>
          <h4>{t('audioTrack')}</h4>
          {audioTracks.length > 1 ? (
            audioTracks.map((a, i) => (
              <button key={i} className={i === audioIdx ? 'selected' : ''} onClick={() => selectAudio(i)}>
                <span className="pcheck">{i === audioIdx && <Icon name="check" size={18} />}</span>
                {audioLabel(a, i)}
              </button>
            ))
          ) : (
            <p className="pmenu-note">{audioMode === 'none' ? t('audioUnsupported') : t('noAudioTracks')}</p>
          )}
        </div>
      )}

      {menu === 'subs' && (
        <div className="pmenu pmenu-subs" dir={ui === 'he' ? 'rtl' : 'ltr'}>
          <h4>{t('subtitles')}</h4>
          <div className="pmenu-list">
            <button className={!subSel ? 'selected' : ''} onClick={() => setSubSel('')}>
              <span className="pcheck">{!subSel && <Icon name="check" size={18} />}</span>
              {t('off')}
            </button>
            {sortedSubs.map((s) => (
              <button key={subKey(s)} className={subKey(s) === subSel ? 'selected' : ''} onClick={() => setSubSel(subKey(s))}>
                <span className="pcheck">{subKey(s) === subSel && <Icon name="check" size={18} />}</span>
                {langName(s.lang, ui)}
                {s.addonName && <small>{s.addonName}</small>}
              </button>
            ))}
          </div>
          {subError && <p className="pmenu-note">{t('error')}</p>}
          <div className="pmenu-row">
            <span>{t('subtitleDelay')}</span>
            <button onClick={() => setSubDelay((d) => +(d - 0.5).toFixed(1))}>−</button>
            <span dir="ltr" className="pmenu-val">
              {subDelay > 0 ? '+' : ''}
              {subDelay.toFixed(1)}s
            </span>
            <button onClick={() => setSubDelay((d) => +(d + 0.5).toFixed(1))}>+</button>
          </div>
          <div className="pmenu-row">
            <span>{t('subtitleSize')}</span>
            {(['small', 'medium', 'large'] as const).map((sz, i) => (
              <button
                key={sz}
                className={(settings.subtitleSize ?? 'medium') === sz ? 'selected' : ''}
                onClick={() => settingsStore.set({ ...settingsStore.get(), subtitleSize: sz })}
                style={{ fontSize: `${0.8 + i * 0.2}rem` }}
              >
                A
              </button>
            ))}
          </div>
        </div>
      )}

      {(error || req.stream.behaviorHints?.notWebReady || req.stream.infoHash) && (
        <div className="player-notes">
          {error && <div className="message message-error">{t('playbackError')}</div>}
          {!error && req.stream.behaviorHints?.notWebReady && <div className="message message-warn">{t('notWebReady')}</div>}
          {req.stream.infoHash && !error && <div className="message">{t('torrentNeedsServer')}</div>}
        </div>
      )}
    </div>
  );
}
