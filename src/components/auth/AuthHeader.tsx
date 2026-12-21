import { Text, View } from 'react-native';

import { BrandLogo } from '@/components/common/Brand';
import { Colors } from '@/constants/colors';
import { Spacing } from '@/constants/spacing';
import { Typography } from '@/constants/typography';
import { createStyles } from '@/constants/theme';

interface AuthHeaderProps {
  heading: string;
  subheading?: string;
}

export function AuthHeader({ heading, subheading }: AuthHeaderProps) {
  return (
    <View style={styles.container}>
      <View style={styles.logo}>
        <BrandLogo size={24} />
      </View>
      <Text style={styles.heading}>{heading}</Text>
      {subheading ? <Text style={styles.subheading}>{subheading}</Text> : null}
    </View>
  );
}

const styles = createStyles(() => ({
  container: {
    gap: Spacing.xs,
    marginBottom: Spacing.lg,
  },
  logo: {
    marginBottom: Spacing.md,
  },
  heading: {
    ...Typography.h1,
    color: Colors.text,
  },
  subheading: {
    ...Typography.body,
    color: Colors.textSecondary,
  },
}));
