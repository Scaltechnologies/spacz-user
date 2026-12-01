import { ActivityIndicator, View } from 'react-native';

import { Colors } from '@/constants/colors';
import { Spacing } from '@/constants/spacing';
import { createStyles } from '@/constants/theme';

interface LoaderProps {
  fullScreen?: boolean;
}

export function Loader({ fullScreen }: LoaderProps) {
  return (
    <View style={[styles.container, fullScreen && styles.fullScreen]}>
      <ActivityIndicator color={Colors.primary} size="large" />
    </View>
  );
}

const styles = createStyles(() => ({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: Spacing.xl,
  },
  fullScreen: {
    flex: 1,
    backgroundColor: Colors.background,
  },
}));
