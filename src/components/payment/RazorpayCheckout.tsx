import * as Linking from 'expo-linking';
import { useMemo, useRef } from 'react';
import { ActivityIndicator, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { WebView, WebViewMessageEvent } from 'react-native-webview';

import {
  RAZORPAY_CHECKOUT_JS,
  RazorpayCheckoutProps,
  checkoutOptions,
  toSuccess,
} from '@/components/payment/razorpay';
import { Colors } from '@/constants/colors';
import { Spacing } from '@/constants/spacing';
import { Typography } from '@/constants/typography';
import { createStyles } from '@/constants/theme';

/**
 * Android / iOS: Razorpay's official Checkout (checkout.js) in a WebView, because Expo Go cannot load the
 * native Razorpay SDK. Results come back through postMessage; the backend verifies them.
 */
export function RazorpayCheckout({ payment, visible, prefill, onSuccess, onDismiss, onError }: RazorpayCheckoutProps) {
  const lastError = useRef<string | null>(null);
  const finished = useRef(false);

  const html = useMemo(() => {
    if (!payment) return '';
    // JSON inside a <script>: escape "<" so no value can close the tag.
    const options = JSON.stringify(checkoutOptions(payment, prefill)).replace(/</g, '\\u003c');
    return `<!DOCTYPE html><html><head>
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1">
<style>html,body{margin:0;height:100%;background:#fff;font-family:sans-serif}</style>
</head><body>
<script>
function send(m){window.ReactNativeWebView.postMessage(JSON.stringify(m));}
function start(){
  try {
    var o = ${options};
    o.handler = function(r){ send({type:'success', payload:r}); };
    o.modal = { ondismiss: function(){ send({type:'dismiss'}); }, confirm_close: true, escape: false };
    var rzp = new Razorpay(o);
    rzp.on('payment.failed', function(r){ send({type:'failed', message:(r && r.error && r.error.description) || 'Payment failed'}); });
    rzp.open();
  } catch (e) { send({type:'error', message:String(e && e.message || e)}); }
}
</script>
<script src="${RAZORPAY_CHECKOUT_JS}" onload="start()" onerror="send({type:'error', message:'Could not load Razorpay Checkout. Check your internet connection.'})"></script>
</body></html>`;
    // payment identity is what matters; a new attempt rebuilds the page
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [payment?.paymentId, payment?.gatewayOrderId]);

  function handleMessage(event: WebViewMessageEvent) {
    let message: { type?: string; payload?: unknown; message?: string };
    try {
      message = JSON.parse(event.nativeEvent.data);
    } catch {
      return;
    }
    if (finished.current) return;
    if (message.type === 'failed') {
      lastError.current = message.message ?? 'Payment failed';
      return;
    }
    if (message.type === 'success') {
      const success = toSuccess(message.payload);
      finished.current = true;
      if (success) onSuccess(success);
      else onError('Razorpay returned an incomplete response. Your payment status will be checked.');
      return;
    }
    if (message.type === 'dismiss') {
      finished.current = true;
      onDismiss(lastError.current);
      return;
    }
    if (message.type === 'error') {
      finished.current = true;
      onError(message.message ?? 'Could not open payment.');
    }
  }

  function close() {
    if (finished.current) return;
    finished.current = true;
    onDismiss(lastError.current);
  }

  if (!payment) return null;

  return (
    <Modal
      visible={visible}
      animationType="slide"
      onRequestClose={close}
      onShow={() => {
        finished.current = false;
        lastError.current = null;
      }}>
      <SafeAreaView style={styles.container}>
        <View style={styles.header}>
          <Text style={styles.title}>Secure payment</Text>
          <Pressable onPress={close} hitSlop={10} accessibilityRole="button" accessibilityLabel="Close payment">
            <Text style={styles.close}>Close</Text>
          </Pressable>
        </View>
        <WebView
          originWhitelist={['*']}
          source={{ html, baseUrl: 'https://checkout.razorpay.com' }}
          onMessage={handleMessage}
          javaScriptEnabled
          domStorageEnabled
          setSupportMultipleWindows={false}
          startInLoadingState
          renderLoading={() => (
            <View style={styles.loading}>
              <ActivityIndicator color={Colors.primary} size="large" />
            </View>
          )}
          // UPI apps, bank intents etc. leave the WebView and open in their own app.
          onShouldStartLoadWithRequest={(request) => {
            const url = request.url;
            if (/^(https?|about|data|blob):/i.test(url)) return true;
            Linking.openURL(url).catch(() => undefined);
            return false;
          }}
          onError={() => {
            if (!finished.current) {
              finished.current = true;
              onError('Could not load the payment page. Check your internet connection and try again.');
            }
          }}
        />
      </SafeAreaView>
    </Modal>
  );
}

const styles = createStyles(() => ({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  title: {
    ...Typography.bodyBold,
    color: Colors.text,
  },
  close: {
    ...Typography.captionBold,
    color: Colors.primary,
  },
  loading: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.background,
  },
}));
