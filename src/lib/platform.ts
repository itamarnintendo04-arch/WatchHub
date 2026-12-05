import { Capacitor } from '@capacitor/core';

export const isNative = () => Capacitor.isNativePlatform();
export const isElectron = () => /Electron/i.test(navigator.userAgent);
export const isIOS = () =>
  /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export const isStandalone = () =>
  window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;

/** Deep link the apps register (Android intent filter, iOS URL scheme, Electron protocol). */
export const APP_CALLBACK = 'watchhub://login-callback';

/** Where Supabase should send the user back after Google / e-mail links. */
export function authRedirectUrl(): string {
  if (isNative() || isElectron()) return APP_CALLBACK;
  return location.origin + location.pathname;
}

/** The public website – apps send Google sign-in through it. */
export const WEB_URL = import.meta.env.VITE_WEB_URL || 'https://itamarnintendo04-arch.github.io/WatchHub/';

export const RELEASES_URL = 'https://github.com/itamarnintendo04-arch/WatchHub/releases/latest';
