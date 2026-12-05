import { useState } from 'react';
import { useT } from '../i18n';
import { promptInstall, useCanInstall } from '../lib/pwa';
import { RELEASES_URL, isElectron, isIOS, isNative, isStandalone } from '../lib/platform';
import { settingsStore, useSettings, type UiLanguage } from '../store/settings';

const SUB_LANGS = [
  ['heb', 'עברית / Hebrew'],
  ['eng', 'English'],
  ['ara', 'العربية / Arabic'],
  ['rus', 'Русский / Russian'],
  ['fre', 'Français'],
  ['spa', 'Español'],
  ['ger', 'Deutsch'],
];

export default function Settings() {
  const t = useT();
  const s = useSettings();
  const [key, setKey] = useState(s.tmdbApiKey);
  const [server, setServer] = useState(s.streamingServerUrl);
  const [saved, setSaved] = useState(false);
  const canInstall = useCanInstall();
  const inApp = isNative() || isElectron() || isStandalone();

  const save = () => {
    settingsStore.set({ ...settingsStore.get(), tmdbApiKey: key.trim(), streamingServerUrl: server.trim() });
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  return (
    <div className="page settings">
      <h1>{t('settings')}</h1>

      <label className="field">
        <span>{t('language')}</span>
        <select
          value={s.uiLanguage}
          onChange={(e) => settingsStore.set({ ...settingsStore.get(), uiLanguage: e.target.value as UiLanguage })}
        >
          <option value="he">עברית</option>
          <option value="en">English</option>
        </select>
      </label>

      <label className="field">
        <span>{t('tmdbKey')}</span>
        <input type="password" dir="ltr" value={key} onChange={(e) => setKey(e.target.value)} autoComplete="off" />
        <small>
          {t('tmdbKeyHelp')}{' '}
          <a href="https://www.themoviedb.org/settings/api" target="_blank" rel="noreferrer">
            themoviedb.org/settings/api
          </a>
        </small>
      </label>

      <label className="field">
        <span>{t('streamingServer')}</span>
        <input type="url" dir="ltr" value={server} onChange={(e) => setServer(e.target.value)} />
        <small>{t('streamingServerHelp')}</small>
      </label>

      <label className="field">
        <span>{t('subtitleLanguage')}</span>
        <select
          value={s.subtitleLanguage}
          onChange={(e) => settingsStore.set({ ...settingsStore.get(), subtitleLanguage: e.target.value })}
        >
          {SUB_LANGS.map(([code, name]) => (
            <option key={code} value={code}>
              {name}
            </option>
          ))}
        </select>
      </label>

      <button className="btn" onClick={save}>
        {saved ? `✓ ${t('saved')}` : t('save')}
      </button>

      <h2>{t('installApp')}</h2>
      <div className="install-box">
        {inApp ? (
          <span>{t('installedAsApp')}</span>
        ) : canInstall ? (
          <button className="btn" onClick={promptInstall}>
            ⤓ {t('installPwa')}
          </button>
        ) : isIOS() ? (
          <span>{t('installIosHint')}</span>
        ) : null}
        <a href={RELEASES_URL} target="_blank" rel="noreferrer">
          {t('downloadApps')} ↗
        </a>
      </div>

      <h2>{t('about')}</h2>
      <p className="muted">{t('aboutText')}</p>
    </div>
  );
}
