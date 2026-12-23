import { Ref, useEffect, useImperativeHandle, useRef } from 'react';

import {
  FIREBASE_SCRIPTS,
  FirebaseOptions,
  LOAD_FAILED,
  PhoneAuthError,
  PhoneVerifierHandle,
  toPhoneAuthError,
} from '@/components/auth/phoneAuth';

interface Confirmation {
  confirm: (code: string) => Promise<{ user: { getIdToken: () => Promise<string> } }>;
}

interface RecaptchaVerifier {
  clear: () => void;
}

interface FirebaseAuth {
  languageCode: string;
  setPersistence: (persistence: string) => Promise<void>;
  signInWithPhoneNumber: (phone: string, verifier: RecaptchaVerifier) => Promise<Confirmation>;
  signOut: () => Promise<void>;
}

interface FirebaseCompat {
  apps: unknown[];
  initializeApp: (options: FirebaseOptions) => unknown;
  auth: {
    (): FirebaseAuth;
    Auth: { Persistence: { NONE: string } };
    RecaptchaVerifier: new (container: HTMLElement, options: { size: 'invisible' }) => RecaptchaVerifier;
  };
}

declare global {
  interface Window {
    firebase?: FirebaseCompat;
  }
}

let sdkPromise: Promise<void> | null = null;

function loadScript(src: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = src;
    script.onload = () => resolve();
    script.onerror = () => reject(new PhoneAuthError(LOAD_FAILED));
    document.body.appendChild(script);
  });
}

/** Loads the Firebase SDK once per page; the auth script needs the app script first. */
function loadSdk(): Promise<void> {
  sdkPromise ??= FIREBASE_SCRIPTS.reduce((previous, src) => previous.then(() => loadScript(src)), Promise.resolve()).catch(
    (err) => {
      sdkPromise = null;
      throw err;
    }
  );
  return sdkPromise;
}

async function getAuth(options: FirebaseOptions): Promise<FirebaseAuth> {
  await loadSdk();
  const firebase = window.firebase;
  if (!firebase) throw new PhoneAuthError(LOAD_FAILED);
  if (firebase.apps.length === 0) firebase.initializeApp(options);
  const auth = firebase.auth();
  auth.languageCode = 'en';
  // The Firebase sign-in only proves the number; it is never kept in the browser.
  await auth.setPersistence(firebase.auth.Auth.Persistence.NONE);
  return auth;
}

/** Web: the Firebase SDK runs in the page; reCAPTCHA opens its own overlay when it needs one. */
export function PhoneVerifier({ ref }: { ref: Ref<PhoneVerifierHandle> }) {
  const confirmation = useRef<Confirmation | null>(null);
  const container = useRef<HTMLElement | null>(null);
  const verifier = useRef<RecaptchaVerifier | null>(null);

  function clearVerifier() {
    try {
      verifier.current?.clear();
    } catch {
      // already gone
    }
    verifier.current = null;
    container.current?.remove();
    container.current = null;
  }

  useEffect(() => clearVerifier, []);

  useImperativeHandle(ref, () => ({
    async sendCode(options, phone) {
      try {
        const auth = await getAuth(options);
        // reCAPTCHA tokens are single use: every SMS gets a fresh widget.
        clearVerifier();
        container.current = document.body.appendChild(document.createElement('div'));
        verifier.current = new window.firebase!.auth.RecaptchaVerifier(container.current, { size: 'invisible' });
        confirmation.current = await auth.signInWithPhoneNumber(phone, verifier.current);
      } catch (err) {
        throw toPhoneAuthError(err);
      } finally {
        clearVerifier();
      }
    },
    async confirmCode(code) {
      if (!confirmation.current) throw new PhoneAuthError('auth/missing-verification-id');
      try {
        const { user } = await confirmation.current.confirm(code);
        const idToken = await user.getIdToken();
        confirmation.current = null;
        await window.firebase?.auth().signOut().catch(() => undefined);
        return idToken;
      } catch (err) {
        throw toPhoneAuthError(err);
      }
    },
  }));

  return null;
}
