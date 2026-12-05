import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  RECOMMENDED_ADDONS,
  installAddon,
  moveAddon,
  refreshAll,
  removeAddon,
  setAddonEnabled,
  useAddons,
} from '../addons/registry';
import { baseUrlOf, normalizeManifestUrl } from '../addons/client';
import type { InstalledAddon } from '../addons/types';
import { Message } from '../components/Notice';
import { useT } from '../i18n';

export default function Addons() {
  const t = useT();
  const addons = useAddons();
  const [qs, setQs] = useSearchParams();
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: 'info' | 'error'; text: string } | null>(null);

  const install = async (input: string) => {
    setBusy(true);
    setMsg(null);
    try {
      const a = await installAddon(input);
      setMsg({ tone: 'info', text: `${t('addonInstalled')}: ${a.manifest.name}` });
      setUrl('');
    } catch (e) {
      setMsg({ tone: 'error', text: `${t('error')}: ${(e as Error).message}` });
    } finally {
      setBusy(false);
    }
  };

  // deep link: #/addons?install=<manifest url>
  useEffect(() => {
    const toInstall = qs.get('install');
    if (toInstall) {
      setUrl(toInstall);
      setQs({}, { replace: true });
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const installedUrls = new Set(addons.map((a) => a.transportUrl));

  return (
    <div className="page addons-page">
      <h1>{t('addons')}</h1>
      <form
        className="install-form"
        onSubmit={(e) => {
          e.preventDefault();
          if (url.trim()) install(url);
        }}
      >
        <input
          type="url"
          inputMode="url"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder={t('addonUrlPlaceholder')}
          dir="ltr"
        />
        <button className="btn" disabled={busy || !url.trim()}>
          {busy ? t('installing') : t('install')}
        </button>
      </form>
      {msg && <Message tone={msg.tone}>{msg.text}</Message>}

      <div className="section-head">
        <h2>{t('installedAddons')}</h2>
        <button className="btn btn-ghost btn-small" onClick={() => refreshAll()}>
          ⟳ {t('refresh')}
        </button>
      </div>
      <div className="addon-list">
        {addons.map((a, i) => (
          <AddonItem key={a.transportUrl} addon={a} first={i === 0} last={i === addons.length - 1} />
        ))}
      </div>

      <h2>{t('recommended')}</h2>
      <div className="addon-list">
        {RECOMMENDED_ADDONS.map((r) => {
          const installed = installedUrls.has(normalizeManifestUrl(r.url));
          return (
            <div className="addon" key={r.url}>
              <div className="addon-logo">{r.name[0]}</div>
              <div className="addon-body">
                <div className="addon-name">{r.name}</div>
                <div className="addon-url" dir="ltr">
                  {r.url}
                </div>
              </div>
              <div className="addon-actions">
                <button className="btn btn-small" disabled={installed || busy} onClick={() => install(r.url)}>
                  {installed ? t('installed') : t('install')}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function AddonItem({ addon, first, last }: { addon: InstalledAddon; first: boolean; last: boolean }) {
  const t = useT();
  const m = addon.manifest;
  const resources = m.resources.map((r) => (typeof r === 'string' ? r : r.name));
  return (
    <div className={`addon ${addon.enabled ? '' : 'addon-disabled'}`}>
      {m.logo ? (
        <img className="addon-logo" src={m.logo} alt="" onError={(e) => (e.currentTarget.style.visibility = 'hidden')} />
      ) : (
        <div className="addon-logo">{m.name[0]}</div>
      )}
      <div className="addon-body">
        <div className="addon-name">
          {m.name} <small>v{m.version}</small> {addon.builtin && <span className="badge">{t('builtin')}</span>}
        </div>
        {m.description && <div className="addon-desc">{m.description}</div>}
        <div className="addon-meta">
          <span>
            {t('types')}: {m.types.map((ty) => t(ty)).join(', ')}
          </span>
          <span>
            {t('resources')}: {resources.join(', ')}
          </span>
          <span>
            {t('catalogs')}: {m.catalogs.length}
          </span>
        </div>
        {!addon.builtin && (
          <div className="addon-url" dir="ltr">
            {addon.transportUrl}
          </div>
        )}
      </div>
      <div className="addon-actions">
        <button className="btn btn-small btn-ghost" disabled={first} onClick={() => moveAddon(addon.transportUrl, -1)} title={t('moveUp')}>
          ▲
        </button>
        <button className="btn btn-small btn-ghost" disabled={last} onClick={() => moveAddon(addon.transportUrl, 1)} title={t('moveDown')}>
          ▼
        </button>
        <button className="btn btn-small btn-ghost" onClick={() => setAddonEnabled(addon.transportUrl, !addon.enabled)}>
          {addon.enabled ? t('enabled') : t('disabled')}
        </button>
        {m.behaviorHints?.configurable && !addon.builtin && (
          <a className="btn btn-small btn-ghost" href={`${baseUrlOf(addon.transportUrl)}/configure`} target="_blank" rel="noreferrer">
            {t('configure')}
          </a>
        )}
        {!addon.builtin && (
          <button className="btn btn-small btn-danger" onClick={() => removeAddon(addon.transportUrl)}>
            {t('uninstall')}
          </button>
        )}
      </div>
    </div>
  );
}
