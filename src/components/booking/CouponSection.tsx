import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, Text, TextInput, View } from 'react-native';

import { Colors } from '@/constants/colors';
import { createStyles } from '@/constants/theme';
import { Typography } from '@/constants/typography';
import * as couponService from '@/services/coupon.service';
import { BookingPlan } from '@/types/booking';
import { Coupon } from '@/types/coupon';
import { formatDateTime } from '@/utils/date';
import { formatCurrency } from '@/utils/formatting';

interface CouponSectionProps {
  studyHallId: string;
  plan: BookingPlan;
  /** Seat price before any discount. */
  baseAmount: number;
  /** `replacedOffer`: the automatic offer this coupon took the place of. */
  applied: { code: string; discount: number; replacedOffer?: string | null } | null;
  busy: boolean;
  disabled: boolean;
  /** The server's reason why the last code was refused. */
  error: string | null;
  /** Applies a code, or removes the coupon (null). Resolves to whether the server accepted it. */
  onChange: (code: string | null) => Promise<boolean>;
}

/** Enter a coupon code or pick one from the list. Every check and price comes from the server. */
export function CouponSection({ studyHallId, plan, baseAmount, applied, busy, disabled, error, onChange }: CouponSectionProps) {
  const [code, setCode] = useState('');
  const [coupons, setCoupons] = useState<Coupon[] | null>(null);
  const [load, setLoad] = useState<'loading' | 'ready' | 'failed' | 'unsupported'>('loading');
  const [open, setOpen] = useState(false);
  const [reloads, setReloads] = useState(0);

  useEffect(() => {
    let stopped = false;
    couponService
      .getAvailableCoupons(studyHallId, plan, baseAmount)
      .then((list) => {
        if (stopped) return;
        setCoupons(list);
        setLoad(list ? 'ready' : 'unsupported');
      })
      .catch(() => {
        if (!stopped) setLoad('failed');
      });
    return () => {
      stopped = true;
    };
  }, [studyHallId, plan, baseAmount, reloads]);

  if (load === 'unsupported') return null;

  const off = disabled || busy;
  const typed = code.trim();

  async function apply(value: string) {
    if (await onChange(value.trim().toUpperCase())) {
      setCode('');
      setOpen(false);
    }
  }

  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <Ionicons name="pricetag-outline" size={18} color={Colors.primaryDark} />
        <Text style={styles.title}>Coupon</Text>
        {busy ? <ActivityIndicator size="small" color={Colors.primary} /> : null}
      </View>

      {applied ? (
        <View style={styles.applied} accessibilityLiveRegion="polite">
          <Ionicons name="checkmark-circle" size={20} color={Colors.successText} />
          <View style={styles.flex}>
            <Text style={styles.appliedCode}>{applied.code} applied</Text>
            <Text style={styles.appliedText}>You save {formatCurrency(applied.discount)}</Text>
            {applied.replacedOffer ? (
              <Text style={styles.appliedText}>Used instead of the offer “{applied.replacedOffer}”: they can’t be combined.</Text>
            ) : null}
          </View>
          <Pressable
            onPress={() => onChange(null)}
            disabled={off}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={`Remove coupon ${applied.code}`}
            style={[styles.textButton, off && styles.off]}>
            <Text style={styles.remove}>Remove</Text>
          </Pressable>
        </View>
      ) : (
        <>
          <View style={styles.entry}>
            <TextInput
              value={code}
              onChangeText={setCode}
              placeholder="Enter coupon code"
              placeholderTextColor={Colors.textMuted}
              autoCapitalize="characters"
              autoCorrect={false}
              maxLength={30}
              editable={!off}
              returnKeyType="done"
              onSubmitEditing={() => typed && !off && apply(typed)}
              accessibilityLabel="Coupon code"
              style={styles.input}
            />
            <Pressable
              onPress={() => apply(typed)}
              disabled={off || !typed}
              accessibilityRole="button"
              accessibilityLabel="Apply coupon"
              style={[styles.apply, (off || !typed) && styles.off]}>
              <Text style={styles.applyText}>Apply</Text>
            </Pressable>
          </View>

          {load === 'ready' && coupons?.length ? (
            <Pressable
              onPress={() => setOpen((value) => !value)}
              accessibilityRole="button"
              accessibilityState={{ expanded: open }}
              style={styles.toggle}>
              <Text style={styles.toggleText}>
                {open ? 'Hide coupons' : `View ${coupons.length} available ${coupons.length === 1 ? 'coupon' : 'coupons'}`}
              </Text>
              <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={16} color={Colors.primary} />
            </Pressable>
          ) : null}
          {load === 'ready' && !coupons?.length ? <Text style={styles.muted}>No coupons are available right now.</Text> : null}
          {load === 'failed' ? (
            <Pressable
              onPress={() => {
                setLoad('loading');
                setReloads((n) => n + 1);
              }}
              accessibilityRole="button"
              style={styles.toggle}>
              <Text style={styles.toggleText}>Couldn’t load the coupons. Tap to try again.</Text>
            </Pressable>
          ) : null}

          {open
            ? coupons?.map((coupon) => (
                <View key={coupon.id} style={[styles.coupon, !coupon.eligible && styles.couponOff]}>
                  <View style={styles.flex}>
                    <Text style={styles.code}>{coupon.code}</Text>
                    <Text style={styles.discount}>{couponService.describeDiscount(coupon)}</Text>
                    <Text style={styles.muted}>{coupon.description || coupon.title}</Text>
                    {coupon.minBookingAmount ? (
                      <Text style={styles.muted}>Minimum booking {formatCurrency(Number(coupon.minBookingAmount))}</Text>
                    ) : null}
                    <Text style={styles.muted}>Valid until {formatDateTime(coupon.expiresAt)}</Text>
                    {!coupon.eligible && coupon.ineligibleReason ? <Text style={styles.reason}>{coupon.ineligibleReason}</Text> : null}
                  </View>
                  {coupon.eligible ? (
                    <Pressable
                      onPress={() => apply(coupon.code)}
                      disabled={off}
                      accessibilityRole="button"
                      accessibilityLabel={`Apply coupon ${coupon.code}`}
                      style={[styles.textButton, off && styles.off]}>
                      <Text style={styles.use}>Apply</Text>
                    </Pressable>
                  ) : null}
                </View>
              ))
            : null}
        </>
      )}
      {error ? (
        <Text style={styles.error} accessibilityRole="alert">
          {error}
        </Text>
      ) : null}
    </View>
  );
}

const styles = createStyles(() => ({
  card: {
    gap: 10,
    padding: 16,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.background,
  },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  title: {
    ...Typography.bodyBold,
    color: Colors.primaryDark,
    flex: 1,
  },
  flex: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  entry: {
    flexDirection: 'row',
    gap: 8,
  },
  input: {
    ...Typography.body,
    flex: 1,
    minWidth: 0,
    height: 46,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.background,
    color: Colors.text,
  },
  apply: {
    height: 46,
    paddingHorizontal: 18,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.brandDeep,
  },
  applyText: {
    ...Typography.captionBold,
    color: Colors.white,
  },
  off: {
    opacity: 0.5,
  },
  applied: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: 14,
    backgroundColor: Colors.successLight,
  },
  appliedCode: {
    ...Typography.captionBold,
    color: Colors.successText,
  },
  appliedText: {
    ...Typography.small,
    color: Colors.successText,
  },
  textButton: {
    minHeight: 40,
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  remove: {
    ...Typography.captionBold,
    color: Colors.errorText,
  },
  use: {
    ...Typography.captionBold,
    color: Colors.primary,
  },
  toggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minHeight: 32,
  },
  toggleText: {
    ...Typography.captionBold,
    color: Colors.primary,
  },
  coupon: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
  },
  couponOff: {
    opacity: 0.75,
  },
  code: {
    ...Typography.captionBold,
    color: Colors.primaryDark,
    letterSpacing: 0.5,
  },
  discount: {
    ...Typography.captionBold,
    color: Colors.successText,
  },
  muted: {
    ...Typography.small,
    color: Colors.textSecondary,
  },
  reason: {
    ...Typography.small,
    color: Colors.warningText,
  },
  error: {
    ...Typography.caption,
    color: Colors.errorText,
  },
}));
