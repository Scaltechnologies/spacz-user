import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { ScrollView, Text, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Circle, G, Path, Rect } from 'react-native-svg';

import { FlowHeader, PrimaryCta } from '@/components/booking/FlowParts';
import { Colors } from '@/constants/colors';
import { createStyles } from '@/constants/theme';
import { Typography } from '@/constants/typography';
import { spaceTypeIcon } from '@/utils/spaceType';

/**
 * A kind of space that cannot be booked yet (Libraries, Reading Rooms, Study Cafés ...). Same visual language
 * as the Around page: soft city illustration, amber COMING SOON pill, navy headline. No halls are listed here.
 */
export default function ComingSoonScreen() {
  const { kind } = useLocalSearchParams<{ kind?: string }>();
  const name = (kind ?? '').trim() || 'This space';
  const { width } = useWindowDimensions();
  const art = Math.min(width, 560);

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right', 'bottom']}>
      <FlowHeader title={name} subtitle="Coming soon" />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <Illustration width={art} icon={spaceTypeIcon(name)} label={name} />

        <View style={styles.body}>
          <View style={styles.pill}>
            <View style={styles.pillDot} />
            <Text style={styles.pillText}>COMING SOON</Text>
          </View>
          <Text style={styles.headline} accessibilityRole="header">
            We&apos;re expanding your study spaces.
          </Text>
          <Text style={styles.message}>
            {name} will open for booking on SPACZ soon. Until then, you can book a seat at a study hall near you.
          </Text>
        </View>

        <View style={styles.actions}>
          <PrimaryCta label="Back to Home" icon="home-outline" iconPosition="start" onPress={() => router.replace('/(tabs)/home')} />
          <Text
            style={styles.link}
            accessibilityRole="link"
            onPress={() => router.replace('/study-centre')}
            suppressHighlighting>
            Find a study hall instead
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

/** A city skyline around a lit tile with the kind's icon, inside dashed rings. */
function Illustration({ width, icon, label }: { width: number; icon: keyof typeof Ionicons.glyphMap; label: string }) {
  const height = (width * 230) / 390;
  const scale = width / 390;
  return (
    <View style={{ width, height, alignSelf: 'center' }} accessible accessibilityRole="image" accessibilityLabel={`${label}, coming soon`}>
      <Svg width={width} height={height} viewBox="0 0 390 230">
        <Circle cx={195} cy={112} r={104} fill="#F4F8FE" />
        <Circle cx={195} cy={112} r={72} fill="none" stroke="#DCE8F8" strokeWidth={1.5} strokeDasharray="4 6" />
        <Circle cx={195} cy={112} r={104} fill="none" stroke="#DCE8F8" strokeWidth={1.5} strokeDasharray="4 6" />
        <G fill="#DCE8F8">
          <Rect x={78} y={150} width={26} height={56} rx={2} />
          <Rect x={108} y={128} width={30} height={78} rx={2} />
          <Rect x={252} y={138} width={28} height={68} rx={2} />
          <Rect x={284} y={158} width={30} height={48} rx={2} />
        </G>
        <G fill="#FFFFFF">
          <Rect x={115} y={140} width={6} height={8} />
          <Rect x={126} y={140} width={6} height={8} />
          <Rect x={115} y={156} width={6} height={8} />
          <Rect x={126} y={156} width={6} height={8} />
          <Rect x={259} y={150} width={6} height={8} />
          <Rect x={269} y={150} width={6} height={8} />
          <Rect x={259} y={166} width={6} height={8} />
        </G>
        <Path d="M50 206h290" stroke="#C9DAF5" strokeWidth={2} strokeLinecap="round" />
        <Rect x={150} y={66} width={90} height={90} rx={26} fill="#123B6D" />
        <Circle cx={232} cy={72} r={9} fill="#F59E0B" />
        <Circle cx={88} cy={70} r={5} fill="#9CC3F5" />
        <Circle cx={306} cy={92} r={4} fill="#F8C76B" />
        <Circle cx={322} cy={60} r={3} fill="#9CC3F5" />
      </Svg>
      <View
        pointerEvents="none"
        style={{ position: 'absolute', left: 150 * scale, top: 66 * scale, width: 90 * scale, height: 90 * scale, alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name={icon} size={44 * scale} color={Colors.white} />
      </View>
    </View>
  );
}

const styles = createStyles(() => ({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  content: {
    paddingTop: 8,
    paddingBottom: 32,
  },
  body: {
    paddingHorizontal: 24,
    paddingTop: 14,
    alignItems: 'center',
  },
  pill: {
    height: 28,
    paddingHorizontal: 12,
    borderRadius: 14,
    backgroundColor: Colors.brandDeep,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  pillDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: Colors.accent,
  },
  pillText: {
    ...Typography.display,
    fontSize: 11,
    lineHeight: 14,
    letterSpacing: 1.1,
    color: Colors.white,
  },
  headline: {
    ...Typography.display,
    marginTop: 16,
    fontSize: 26,
    lineHeight: 32,
    textAlign: 'center',
    color: Colors.primaryDark,
  },
  message: {
    ...Typography.caption,
    marginTop: 10,
    fontSize: 14,
    lineHeight: 21,
    textAlign: 'center',
    color: Colors.textSecondary,
  },
  actions: {
    marginTop: 28,
    paddingHorizontal: 20,
    gap: 6,
  },
  link: {
    ...Typography.captionBold,
    fontSize: 14,
    fontFamily: Typography.h1.fontFamily,
    fontWeight: '700',
    color: '#1565D8',
    textAlign: 'center',
    paddingVertical: 12,
  },
}));
