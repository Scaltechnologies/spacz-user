import { Ionicons } from '@expo/vector-icons';
import * as Linking from 'expo-linking';
import { Pressable, Text, View } from 'react-native';

import { Colors } from '@/constants/colors';
import { Config } from '@/constants/config';
import { Radius, Spacing } from '@/constants/spacing';
import { createStyles } from '@/constants/theme';
import { Typography } from '@/constants/typography';

export interface LegalSection {
  heading: string;
  body?: string;
  bullets?: string[];
}

interface LegalDocumentProps {
  intro: string;
  sections: LegalSection[];
  /**
   * Shows a "Draft — pending legal review" notice. Set this until the text has been approved by the
   * business's legal adviser; nothing in a draft should be relied on as a final legal commitment.
   */
  draft?: boolean;
  /** Shows the support email (the only published SPACZ contact) at the end. */
  showContact?: boolean;
}

export function LegalDocument({ intro, sections, draft = false, showContact = true }: LegalDocumentProps) {
  return (
    <View style={styles.container}>
      {draft ? (
        <View style={styles.draft} accessibilityRole="alert">
          <Ionicons name="document-text-outline" size={18} color={Colors.warningText} />
          <Text style={styles.draftText}>
            Draft — pending legal review. This summary describes how the app works today and may change before it is finalised.
          </Text>
        </View>
      ) : null}
      <Text style={styles.intro}>{intro}</Text>
      {sections.map((section, index) => (
        <View key={section.heading} style={styles.section}>
          <Text style={styles.heading} accessibilityRole="header">
            {index + 1}. {section.heading}
          </Text>
          {section.body ? <Text style={styles.body}>{section.body}</Text> : null}
          {section.bullets?.map((bullet) => (
            <View key={bullet} style={styles.bulletRow}>
              <Text style={styles.bulletDot}>•</Text>
              <Text style={[styles.body, styles.flex]}>{bullet}</Text>
            </View>
          ))}
        </View>
      ))}
      {showContact ? (
        <Pressable
          onPress={() => Linking.openURL(`mailto:${Config.supportEmail}`).catch(() => undefined)}
          accessibilityRole="link"
          style={({ pressed }) => [styles.contact, pressed && styles.pressed]}>
          <Ionicons name="mail-outline" size={18} color={Colors.primary} />
          <View style={styles.flex}>
            <Text style={styles.contactLabel}>Questions? Write to us</Text>
            <Text style={styles.contactValue}>{Config.supportEmail}</Text>
          </View>
          <Ionicons name="chevron-forward" size={16} color={Colors.textMuted} />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = createStyles(() => ({
  container: {
    gap: Spacing.md,
    paddingBottom: Spacing.xl,
  },
  flex: {
    flex: 1,
  },
  pressed: {
    opacity: 0.8,
  },
  draft: {
    flexDirection: 'row',
    gap: Spacing.xs,
    padding: Spacing.sm,
    borderRadius: Radius.md,
    backgroundColor: Colors.warningLight,
  },
  draftText: {
    ...Typography.caption,
    color: Colors.warningText,
    flex: 1,
  },
  intro: {
    ...Typography.body,
    color: Colors.textSecondary,
  },
  section: {
    gap: Spacing.xxs,
  },
  heading: {
    ...Typography.bodyBold,
    color: Colors.text,
  },
  body: {
    ...Typography.body,
    color: Colors.textSecondary,
  },
  bulletRow: {
    flexDirection: 'row',
    gap: Spacing.xs,
    paddingLeft: Spacing.xs,
  },
  bulletDot: {
    ...Typography.body,
    color: Colors.textSecondary,
  },
  contact: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    padding: Spacing.md,
    borderRadius: Radius.lg,
    backgroundColor: Colors.surface,
    marginTop: Spacing.sm,
  },
  contactLabel: {
    ...Typography.small,
    color: Colors.textSecondary,
  },
  contactValue: {
    ...Typography.bodyBold,
    color: Colors.primary,
  },
}));
