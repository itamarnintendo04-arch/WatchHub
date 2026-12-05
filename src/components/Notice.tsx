import { Link } from 'react-router-dom';
import type { ReactNode } from 'react';
import { useT } from '../i18n';
import { useSettings } from '../store/settings';

export function Spinner() {
  const t = useT();
  return (
    <div className="spinner-wrap">
      <div className="spinner" aria-label={t('loading')} />
    </div>
  );
}

export function Message({ children, tone = 'info' }: { children: ReactNode; tone?: 'info' | 'error' | 'warn' }) {
  return <div className={`message message-${tone}`}>{children}</div>;
}

export function TmdbKeyNotice() {
  const t = useT();
  const { tmdbApiKey } = useSettings();
  if (tmdbApiKey.trim()) return null;
  return (
    <Message tone="warn">
      {t('tmdbMissing')}{' '}
      <Link to="/settings" className="btn btn-small">
        {t('goToSettings')}
      </Link>
    </Message>
  );
}
