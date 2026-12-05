import { useSyncExternalStore } from 'react';
import type { User } from '@supabase/supabase-js';
import { App as CapApp } from '@capacitor/app';
import { Browser } from '@capacitor/browser';
import { supabase } from './supabase';
import { APP_CALLBACK, WEB_URL, authRedirectUrl, isElectron, isNative } from './platform';

export interface AuthState {
  ready: boolean;
  user: User | null;
  /** true after opening a password-reset link: show the "new password" form */
  recovery: boolean;
  /** error returned by a redirect (expired link etc.) */
  redirectError: string | null;
}

let state: AuthState = { ready: !supabase, user: null, recovery: false, redirectError: null };
const listeners = new Set<() => void>();
const set = (patch: Partial<AuthState>) => {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
};
export const authStore = {
  get: () => state,
  subscribe: (l: () => void) => {
    listeners.add(l);
    return () => listeners.delete(l);
  },
};
export const useAuth = () => useSyncExternalStore(authStore.subscribe, authStore.get, authStore.get);

/** Removes ?code= / ?error= left by an auth redirect, keeping the #/route. */
function cleanUrl() {
  const p = new URLSearchParams(location.search);
  const err = p.get('error_description') || p.get('error');
  if (err) set({ redirectError: err.replace(/\+/g, ' ') });
  if (p.has('code') || p.has('error')) history.replaceState(null, '', location.pathname + (location.hash || '#/'));
}

async function handleCallbackUrl(url: string) {
  if (!supabase) return;
  const u = new URL(url);
  const params = new URLSearchParams(u.search || u.hash.replace(/^#/, ''));
  const code = params.get('code');
  const err = params.get('error_description') || params.get('error');
  if (err) set({ redirectError: err });
  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) set({ redirectError: error.message });
  }
  if (isNative()) Browser.close().catch(() => {});
  location.hash = '#/account';
}

export async function initAuth() {
  if (!supabase) return;
  supabase.auth.onAuthStateChange((event, session) => {
    set({ user: session?.user ?? null, ready: true });
    if (event === 'PASSWORD_RECOVERY') {
      set({ recovery: true });
      location.hash = '#/account';
    }
  });
  if (isNative()) {
    CapApp.addListener('appUrlOpen', ({ url }) => {
      if (url.startsWith('watchhub://')) handleCallbackUrl(url);
    });
  }
  const { data } = await supabase.auth.getSession();
  set({ user: data.session?.user ?? null, ready: true });
  cleanUrl();
}

function need() {
  if (!supabase) throw new Error('ACCOUNTS_DISABLED');
  return supabase;
}

export async function signInWithGoogle() {
  const sb = need();
  const app = isNative() || isElectron();
  // Apps: the PKCE verifier stays in the app; the Google sign-in itself happens on the website
  // (#/app-login), which then returns the user to the app via watchhub://login-callback.
  const { data, error } = await sb.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: app ? APP_CALLBACK : authRedirectUrl(), skipBrowserRedirect: app },
  });
  if (error) throw error;
  if (app && data.url) {
    const url = `${WEB_URL}#/app-login?next=${encodeURIComponent(data.url)}`;
    if (isNative()) await Browser.open({ url });
    else window.open(url, '_blank');
  }
}

/** Only Supabase authorize URLs that return to the app are accepted by the website hand-off page. */
export function isValidAppLoginUrl(next: string | null): next is string {
  const base = import.meta.env.VITE_SUPABASE_URL;
  if (!next || !base) return false;
  try {
    const u = new URL(next);
    const b = new URL(base);
    return (
      u.origin === b.origin &&
      u.pathname === '/auth/v1/authorize' &&
      u.searchParams.get('provider') === 'google' &&
      u.searchParams.get('redirect_to') === APP_CALLBACK &&
      !!u.searchParams.get('code_challenge')
    );
  } catch {
    return false;
  }
}

export async function signInWithPassword(email: string, password: string) {
  const { error } = await need().auth.signInWithPassword({ email, password });
  if (error) throw error;
}

/** Returns true when the user must confirm the address by e-mail first. */
export async function signUp(email: string, password: string): Promise<boolean> {
  const { data, error } = await need().auth.signUp({
    email,
    password,
    options: { emailRedirectTo: authRedirectUrl() },
  });
  if (error) throw error;
  return !data.session;
}

export async function sendPasswordReset(email: string) {
  const { error } = await need().auth.resetPasswordForEmail(email, { redirectTo: authRedirectUrl() });
  if (error) throw error;
}

export async function updatePassword(password: string) {
  const { error } = await need().auth.updateUser({ password });
  if (error) throw error;
  set({ recovery: false });
}

export async function signOut() {
  await need().auth.signOut();
}

export const clearRedirectError = () => set({ redirectError: null });
