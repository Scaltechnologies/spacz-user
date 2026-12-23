import { Ref, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { BackHandler, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';

import {
  CANCELLED,
  FirebaseOptions,
  LOAD_FAILED,
  PhoneAuthError,
  PhoneVerifierHandle,
  TIMED_OUT,
} from '@/components/auth/phoneAuth';
import { type PageMessage, phoneVerifierPage } from '@/components/auth/phoneVerifierPage';
import { Colors } from '@/constants/colors';
import { Spacing } from '@/constants/spacing';
import { createStyles } from '@/constants/theme';
import { Typography } from '@/constants/typography';

const LOAD_TIMEOUT_MS = 20_000;
const CONFIRM_TIMEOUT_MS = 30_000;

interface Pending {
  id: number;
  /** Page function call, sent as soon as the page is ready. */
  script: string;
  resolve: (idToken: string) => void;
  reject: (err: PhoneAuthError) => void;
  timer?: ReturnType<typeof setTimeout>;
}

/**
 * Android / iOS: Firebase Phone Auth in a WebView (like RazorpayCheckout), so the app needs no native Firebase
 * module. The WebView stays loaded between "send" and "confirm" because it holds the verification; it is only
 * shown while an SMS is being requested, when reCAPTCHA may ask the user something.
 */
export function PhoneVerifier({ ref }: { ref: Ref<PhoneVerifierHandle> }) {
  const webView = useRef<WebView<object>>(null);
  const pending = useRef<Pending | null>(null);
  const ready = useRef(false);
  const nextId = useRef(1);
  const [page, setPage] = useState<{ key: number; options: FirebaseOptions } | null>(null);
  const [isChecking, setIsChecking] = useState(false);

  function settle(finish: (request: Pending) => void) {
    const request = pending.current;
    if (!request) return;
    pending.current = null;
    clearTimeout(request.timer);
    setIsChecking(false);
    finish(request);
  }

  /** Fails the open request and unloads the page, so the next attempt starts clean. */
  function abort(code: string) {
    ready.current = false;
    setPage(null);
    settle((request) => request.reject(new PhoneAuthError(code)));
  }

  function run(call: (id: number) => string, timeoutMs: number, timeoutCode: string): Promise<string> {
    settle((request) => request.reject(new PhoneAuthError(CANCELLED)));
    return new Promise((resolve, reject) => {
      const id = nextId.current++;
      pending.current = { id, script: `${call(id)};true;`, resolve, reject };
      pending.current.timer = setTimeout(() => abort(timeoutCode), timeoutMs);
      if (ready.current) webView.current?.injectJavaScript(pending.current.script);
    });
  }

  useImperativeHandle(ref, () => ({
    async sendCode(options, phone) {
      const isLoaded = ready.current;
      if (!isLoaded) setPage((current) => ({ key: (current?.key ?? 0) + 1, options }));
      setIsChecking(true);
      const sent = run((id) => `sendCode(${id},${JSON.stringify(phone)})`, LOAD_TIMEOUT_MS, LOAD_FAILED);
      // The time limit is for loading the page: a reCAPTCHA question may take as long as the user needs.
      if (isLoaded) clearTimeout(pending.current?.timer);
      await sent;
    },
    async confirmCode(code) {
      if (!ready.current) throw new PhoneAuthError('auth/missing-verification-id');
      return run((id) => `confirmCode(${id},${JSON.stringify(code)})`, CONFIRM_TIMEOUT_MS, TIMED_OUT);
    },
  }));

  // Leaving the flow drops the request.
  useEffect(
    () => () => {
      clearTimeout(pending.current?.timer);
      pending.current?.reject(new PhoneAuthError(CANCELLED));
      pending.current = null;
    },
    []
  );

  useEffect(() => {
    if (!isChecking) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      abort(CANCELLED);
      return true;
    });
    return () => subscription.remove();
    // abort only uses refs and state setters
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isChecking]);

  function handleMessage(event: WebViewMessageEvent) {
    let message: PageMessage;
    try {
      message = JSON.parse(event.nativeEvent.data);
    } catch {
      return;
    }
    if (message.type === 'load-failed') {
      abort(LOAD_FAILED);
      return;
    }
    if (message.type === 'ready') {
      ready.current = true;
      if (!pending.current) return;
      clearTimeout(pending.current.timer);
      webView.current?.injectJavaScript(pending.current.script);
      return;
    }
    if (message.id !== pending.current?.id) return; // an answer to a request that was cancelled
    if (message.type === 'sent') settle((request) => request.resolve(''));
    else if (message.type === 'verified' && message.idToken) {
      const { idToken } = message;
      settle((request) => request.resolve(idToken));
    } else if (message.type === 'error') {
      settle((request) => request.reject(new PhoneAuthError(message.code ?? '')));
    }
  }

  if (!page) return null;

  return (
    <View
      style={[styles.overlay, isChecking ? null : styles.hidden]}
      pointerEvents={isChecking ? 'auto' : 'none'}
      accessibilityElementsHidden={!isChecking}
      importantForAccessibility={isChecking ? 'auto' : 'no-hide-descendants'}>
      <SafeAreaView style={styles.container}>
        <View style={styles.header}>
          <Text style={styles.title}>Security check</Text>
          <Pressable onPress={() => abort(CANCELLED)} hitSlop={10} accessibilityRole="button">
            <Text style={styles.cancel}>Cancel</Text>
          </Pressable>
        </View>
        <WebView
          key={page.key}
          ref={webView}
          style={styles.web}
          originWhitelist={['*']}
          // reCAPTCHA only runs on a domain that is authorised in the Firebase project.
          source={{
            html: phoneVerifierPage(page.options, { background: Colors.background, text: Colors.textSecondary }),
            baseUrl: `https://${page.options.authDomain}`,
          }}
          onMessage={handleMessage}
          javaScriptEnabled
          domStorageEnabled
          setSupportMultipleWindows={false}
          onShouldStartLoadWithRequest={(request) => /^(https|about|data|blob):/i.test(request.url)}
          onError={() => abort(LOAD_FAILED)}
          onRenderProcessGone={() => abort(LOAD_FAILED)}
          onContentProcessDidTerminate={() => abort(LOAD_FAILED)}
        />
      </SafeAreaView>
    </View>
  );
}

const styles = createStyles(() => ({
  overlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: Colors.background,
  },
  hidden: {
    opacity: 0,
  },
  container: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  title: {
    ...Typography.bodyBold,
    color: Colors.text,
  },
  cancel: {
    ...Typography.captionBold,
    color: Colors.primary,
  },
  web: {
    flex: 1,
    backgroundColor: Colors.background,
  },
}));
