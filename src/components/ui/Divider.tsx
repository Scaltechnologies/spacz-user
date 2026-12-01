import { StyleSheet, View, ViewStyle } from 'react-native';

import { Colors } from '@/constants/colors';
import { createStyles } from '@/constants/theme';

export function Divider({ style }: { style?: ViewStyle }) {
  return <View style={[styles.divider, style]} />;
}

const styles = createStyles(() => ({
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: Colors.divider,
    width: '100%',
  },
}));
