import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useState } from 'react';
import { StyleProp, View, ViewStyle } from 'react-native';

import { Colors } from '@/constants/colors';
import { Radius } from '@/constants/spacing';
import { createStyles } from '@/constants/theme';

interface ImagePlaceholderProps {
  uri?: string | null;
  icon?: keyof typeof Ionicons.glyphMap;
  style?: StyleProp<ViewStyle>;
  borderRadius?: number;
  /** contain keeps the whole image visible (logos, documents); cover fills the frame (photos). */
  fit?: 'cover' | 'contain';
  accessibilityLabel?: string;
}

/**
 * A remote image with a neutral background while it loads and an icon fallback when there is no image or it
 * fails to load (offline, deleted photo, blocked URL) — never a broken-image box.
 */
export function ImagePlaceholder({ uri, icon = 'image-outline', style, borderRadius = Radius.md, fit = 'cover', accessibilityLabel }: ImagePlaceholderProps) {
  const [failedUri, setFailedUri] = useState<string | null>(null);
  if (uri && failedUri !== uri) {
    return (
      <Image
        source={{ uri }}
        style={[styles.image, { borderRadius }, style as StyleProp<Record<string, unknown>>]}
        contentFit={fit}
        transition={150}
        recyclingKey={uri}
        accessibilityLabel={accessibilityLabel}
        onError={() => setFailedUri(uri)}
      />
    );
  }
  return (
    <View style={[styles.placeholder, { borderRadius }, style]} accessibilityLabel={accessibilityLabel}>
      <Ionicons name={icon} size={28} color={Colors.textMuted} />
    </View>
  );
}

const styles = createStyles(() => ({
  image: {
    width: '100%',
    height: '100%',
    backgroundColor: Colors.surfaceAlt,
  },
  placeholder: {
    width: '100%',
    height: '100%',
    backgroundColor: Colors.surfaceAlt,
    alignItems: 'center',
    justifyContent: 'center',
  },
}));
