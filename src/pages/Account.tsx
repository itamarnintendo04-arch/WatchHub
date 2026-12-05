import { useState, type FormEvent } from 'react';
import { useT } from '../i18n';
import {
  clearRedirectError,
  sendPasswordReset,
  signInWithGoogle,
  signInWithPassword,
  signOut,
  signUp,
  updatePassword,
  useAuth,
} from '../lib/auth';
import { supabase } from '../lib/supabase';
import { syncNow, useSync } from '../lib/sync';
import { Message, Spinner } from '../components/Notice';

type Mode = 'signIn' | 'signUp' | 'reset';

export const GoogleIcon = () => (
  <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden>
    <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
    <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
    <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
    <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
  </svg>
);

export default function Account() {
  const t = useT();
  const auth = useAuth();
  const sync = useSync();
  const [mode, setMode] = useState<Mode>('signIn');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: 'info' | 'error'; text: string } | null>(null);

  const run = async (fn: () => Promise<string | void>) => {
    setBusy(true);
    setMsg(null);
    clearRedirectError();
    try {
      const ok = await fn();
      if (ok) setMsg({ tone: 'info', text: ok });
    } catch (e) {
      setMsg({ tone: 'error', text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  };

  if (!supabase) {
    return (
      <div className="page narrow">
        <h1>{t('account')}</h1>
        <Message tone="warn">{t('accountsDisabled')}</Message>
      </div>
    );
  }
  if (!auth.ready) return <Spinner />;

  const feedback = (
    <>
      {auth.redirectError && <Message tone="error">{auth.redirectError}</Message>}
      {msg && <Message tone={msg.tone}>{msg.text}</Message>}
    </>
  );

  // opened from a password-reset e-mail
  if (auth.recovery && auth.user) {
    return (
      <div className="page narrow">
        <h1>{t('setNewPassword')}</h1>
        <form
          className="auth-form"
          onSubmit={(e) => {
            e.preventDefault();
            run(async () => (await updatePassword(password), t('passwordUpdated')));
          }}
        >
          <input type="password" dir="ltr" autoComplete="new-password" minLength={6} required placeholder={t('newPassword')} value={password} onChange={(e) => setPassword(e.target.value)} />
          <button className="btn" disabled={busy}>{busy ? t('pleaseWait') : t('setNewPassword')}</button>
        </form>
        {feedback}
      </div>
    );
  }

  if (auth.user) {
    const u = auth.user;
    const name = (u.user_metadata?.full_name as string) || u.email;
    const avatar = u.user_metadata?.avatar_url as string | undefined;
    const statusText =
      sync.status === 'synced' ? t('syncSynced') : sync.status === 'syncing' ? t('syncSyncing') : sync.status === 'error' ? t('syncError') : '';
    return (
      <div className="page narrow">
        <h1>{t('account')}</h1>
        <div className="profile">
          {avatar ? <img src={avatar} alt="" referrerPolicy="no-referrer" /> : <div className="avatar">{(name ?? '?')[0].toUpperCase()}</div>}
          <div>
            <div className="profile-name">{name}</div>
            <div className="muted" dir="ltr">{u.email}</div>
          </div>
        </div>
        <div className="sync-row">
          <span className={`sync-dot sync-${sync.status}`} />
          <span>
            {t('syncStatus')}: {statusText}
            {sync.lastSync ? ` · ${new Date(sync.lastSync).toLocaleTimeString()}` : ''}
          </span>
          <button className="btn btn-ghost btn-small" onClick={() => syncNow()} disabled={sync.status === 'syncing'}>
            ⟳ {t('syncNow')}
          </button>
        </div>
        {sync.error && <Message tone="error">{sync.error}</Message>}
        {feedback}
        <button className="btn btn-danger" onClick={() => run(async () => void (await signOut()))}>
          {t('signOut')}
        </button>
      </div>
    );
  }

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (mode === 'signIn') run(() => signInWithPassword(email, password));
    else if (mode === 'signUp') run(async () => ((await signUp(email, password)) ? t('confirmEmailSent') : undefined));
    else run(async () => (await sendPasswordReset(email), t('resetSent')));
  };

  return (
    <div className="page narrow">
      <h1>{t('account')}</h1>
      <p className="muted">{t('accountWhy')}</p>
      {mode !== 'reset' && (
        <>
          <div className="tabs">
            <button className={`tab ${mode === 'signIn' ? 'active' : ''}`} onClick={() => setMode('signIn')}>{t('signIn')}</button>
            <button className={`tab ${mode === 'signUp' ? 'active' : ''}`} onClick={() => setMode('signUp')}>{t('signUp')}</button>
          </div>
          <button className="btn btn-google" disabled={busy} onClick={() => run(() => signInWithGoogle())}>
            <GoogleIcon /> {t('continueWithGoogle')}
          </button>
          <div className="divider"><span>{t('or')}</span></div>
        </>
      )}
      <form className="auth-form" onSubmit={submit}>
        <input type="email" dir="ltr" autoComplete="email" required placeholder={t('email')} value={email} onChange={(e) => setEmail(e.target.value)} />
        {mode !== 'reset' && (
          <input
            type="password"
            dir="ltr"
            autoComplete={mode === 'signUp' ? 'new-password' : 'current-password'}
            minLength={6}
            required
            placeholder={mode === 'signUp' ? `${t('password')} (${t('passwordMin')})` : t('password')}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        )}
        <button className="btn" disabled={busy}>
          {busy ? t('pleaseWait') : mode === 'signIn' ? t('signIn') : mode === 'signUp' ? t('signUp') : t('sendResetLink')}
        </button>
      </form>
      {mode === 'signIn' && (
        <button className="link-btn" onClick={() => setMode('reset')}>{t('forgotPassword')}</button>
      )}
      {mode === 'reset' && (
        <button className="link-btn" onClick={() => setMode('signIn')}>‹ {t('backToSignIn')}</button>
      )}
      {feedback}
    </div>
  );
}
