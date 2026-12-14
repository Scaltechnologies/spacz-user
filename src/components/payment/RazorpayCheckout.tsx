import { Ionicons } from '@expo/vector-icons';
import * as Linking from 'expo-linking';
import { useEffect, useMemo, useRef } from 'react';
import { ActivityIndicator, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { WebView, WebViewMessageEvent } from 'react-native-webview';

import { checkoutOptions, RAZORPAY_SCRIPT_URL, RazorpayCheckoutProps } from '@/components/payment/razorpay';
import { Colors } from '@/constants/colors';
import { Spacing } from '@/constants/spacing';
import { Typography } from '@/constants/typography';

/**
 * Razorpay Checkout on iOS / Android: Razorpay's own checkout.js inside a full-screen WebView, so it
 * runs in Expo Go and dev builds alike. The page posts the result back with postMessage. UPI app
 * links (upi://, intent://, tez://, phonepe:// …) are handed to the OS so the UPI app opens.
 */
export function RazorpayCheckout({ request, onSuccess, onDismiss, onFailedAttempt }: RazorpayCheckoutProps) {
  const settled = useRef(false);

  useEffect(() => {
    settled.current = false;
  }, [request]);

  const html = useMemo(() => {
    if (!request) return '';
    // \u003c keeps any '<' in the text from closing the script tag.
    const options = JSON.stringify(checkoutOptions(request)).replace(/</g, '\\u003c');
    return `<!DOCTYPE html><html><head>
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1" />
<style>html,body{margin:0;height:100%;background:#fff;font-family:sans-serif}
#m{display:flex;height:100%;align-items:center;justify-content:center;color:#6B7280;font-size:14px}</style>
</head><body><div id="m">Opening secure checkout…</div>
<script src="${RAZORPAY_SCRIPT_URL}"></script>
<script>
  function send(type, data) { window.ReactNativeWebView.postMessage(JSON.stringify({ type: type, data: data || null })); }
  try {
    var options = ${options};
    options.handler = function (res) { send('success', res); };
    options.modal = { ondismiss: function () { send('dismiss'); }, escape: false, confirm_close: true };
    var rzp = new Razorpay(options);
    rzp.on('payment.failed', function (res) {
      send('failed', (res && res.error && res.error.description) || 'Payment failed');
    });
    rzp.open();
  } catch (e) {
    send('error', String(e && e.message || e));
  }
</script></body></html>`;
  }, [request]);

  function finish(callback: () => void) {
    if (settled.current) return;
    settled.current = true;
    callback();
  }

  function handleMessage(event: WebViewMessageEvent) {
    let message: { type: string; data: unknown };
    try {
      message = JSON.parse(event.nativeEvent.data);
    } catch {
      return;
    }
    if (message.type === 'success') {
      finish(() => onSuccess(message.data as Parameters<typeof onSuccess>[0]));
    } else if (message.type === 'failed') {
      onFailedAttempt?.(String(message.data));
    } else {
      finish(onDismiss);
    }
  }

  return (
    <Modal visible={!!request} animationType="slide" onRequestClose={() => finish(onDismiss)}>
      <SafeAreaView style={styles.container}>
        <View style={styles.header}>
          <Ionicons name="lock-closed" size={16} color={Colors.success} />
          <Text style={styles.title}>Secure payment</Text>
          <Pressable onPress={() => finish(onDismiss)} hitSlop={10} accessibilityLabel="Close payment">
            <Ionicons name="close" size={24} color={Colors.text} />
          </Pressable>
        </View>
        {request ? (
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
                <ActivityIndicator color={Colors.primary} />
              </View>
            )}
            onShouldStartLoadWithRequest={(nav) => {
              if (/^(https?|about|data|blob):/i.test(nav.url)) return true;
              Linking.openURL(nav.url).catch(() => onFailedAttempt?.('No app found to complete this payment.'));
              return false;
            }}
          />
        ) : null}
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  title: {
    ...Typography.bodyBold,
    color: Colors.text,
    flex: 1,
  },
  loading: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
