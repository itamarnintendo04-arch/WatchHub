import { useSearchParams } from 'react-router-dom';
import { useT } from '../i18n';
import { isValidAppLoginUrl } from '../lib/auth';
import { GoogleIcon } from './Account';

/**
 * Website page the apps open for "Continue with Google".
 * Google sign-in happens here, then Supabase returns the user to the app (watchhub://login-callback).
 */
export default function AppLogin() {
  const t = useT();
  const [qs] = useSearchParams();
  const next = qs.get('next');
  const valid = isValidAppLoginUrl(next);
  return (
    <div className="app-login">
      <div className="app-login-card">
        <img src="./icon.svg" alt="WatchHub" width={72} height={72} />
        <h1>{t('appLoginTitle')}</h1>
        {valid ? (
          <>
            <p className="muted">{t('appLoginText')}</p>
            <a className="btn btn-google" href={next!}>
              <GoogleIcon /> {t('continueWithGoogle')}
            </a>
          </>
        ) : (
          <p className="message message-error">{t('appLoginInvalid')}</p>
        )}
      </div>
    </div>
  );
}
