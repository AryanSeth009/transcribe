import { useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from './supabase';

/** The signed-in session, or null. */
export function useSession(): Session | null {
  const [session, setSession] = useState<Session | null>(null);
  useEffect(() => {
    if (!supabase) return;
    void supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_event, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);
  return session;
}

const back = () => window.location.origin + window.location.pathname;

export async function signInWithGoogle(): Promise<string | null> {
  if (!supabase) return 'Accounts are not set up on this site.';
  const { error } = await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: back() } });
  return error?.message ?? null;
}

/** Sends a sign-in link to the email address. */
export async function signInWithEmail(email: string): Promise<string | null> {
  if (!supabase) return 'Accounts are not set up on this site.';
  const { error } = await supabase.auth.signInWithOtp({ email, options: { emailRedirectTo: back() } });
  return error?.message ?? null;
}

export async function signOut() {
  await supabase?.auth.signOut();
}
