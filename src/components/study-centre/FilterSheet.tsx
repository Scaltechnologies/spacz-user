import { Ionicons } from '@expo/vector-icons';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PrimaryCta } from '@/components/booking/FlowParts';
import { Colors } from '@/constants/colors';
import { createStyles } from '@/constants/theme';
import { Typography } from '@/constants/typography';

export interface SheetSection {
  title: string;
  options: { key: string; label: string; icon?: keyof typeof Ionicons.glyphMap }[];
  /** Selected option key, or null for none. */
  selected: string | null;
  /** Tapping the selected option again clears it (not for sort, which always has one). */
  clearable?: boolean;
  onSelect: (key: string | null) => void;
}

/** Bottom sheet with the listing's filter groups (location, exam, sort). Changes apply as they are tapped. */
export function FilterSheet({
  visible,
  onClose,
  sections,
  onClearAll,
  resultLabel,
}: {
  visible: boolean;
  onClose: () => void;
  sections: SheetSection[];
  onClearAll?: () => void;
  resultLabel: string;
}) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityRole="button" accessibilityLabel="Close filters" />
      <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 12) + 12 }]} accessibilityViewIsModal>
        <View style={styles.grabber} />
        <View style={styles.titleRow}>
          <Text style={styles.title} accessibilityRole="header">
            Filters
          </Text>
          {onClearAll ? (
            <Pressable onPress={onClearAll} hitSlop={8} accessibilityRole="button">
              <Text style={styles.clear}>Clear all</Text>
            </Pressable>
          ) : null}
        </View>
        <ScrollView style={styles.scroll} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          {sections.map((section) => (
            <View key={section.title} style={styles.section}>
              <Text style={styles.sectionTitle}>{section.title}</Text>
              <View style={styles.chips}>
                {section.options.map((option) => {
                  const on = option.key === section.selected;
                  return (
                    <Pressable
                      key={option.key}
                      onPress={() => section.onSelect(on && section.clearable !== false ? null : option.key)}
                      accessibilityRole="button"
                      accessibilityState={{ selected: on }}
                      style={[styles.chip, on && styles.chipOn]}>
                      {option.icon ? <Ionicons name={option.icon} size={15} color={on ? Colors.white : Colors.text} /> : null}
                      <Text style={[styles.chipText, on && styles.chipTextOn]}>{option.label}</Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          ))}
        </ScrollView>
        <PrimaryCta label={resultLabel} icon={null} onPress={onClose} />
      </View>
    </Modal>
  );
}

const styles = createStyles(() => ({
  backdrop: {
    flex: 1,
    backgroundColor: Colors.overlay,
  },
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    maxHeight: '82%',
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
    backgroundColor: Colors.background,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 20,
    paddingTop: 10,
  },
  grabber: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: Colors.border,
  },
  titleRow: {
    marginTop: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  title: {
    ...Typography.display,
    fontSize: 18,
    color: Colors.primaryDark,
  },
  clear: {
    ...Typography.captionBold,
    fontFamily: Typography.h1.fontFamily,
    fontWeight: '700',
    color: '#1565D8',
  },
  scroll: {
    flexGrow: 0,
    marginTop: 8,
    marginBottom: 14,
  },
  content: {
    gap: 18,
    paddingBottom: 4,
  },
  section: {
    gap: 10,
  },
  sectionTitle: {
    ...Typography.bodyBold,
    fontFamily: Typography.h1.fontFamily,
    fontWeight: '700',
    color: Colors.text,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    minHeight: 40,
    paddingHorizontal: 14,
    borderRadius: 20,
    backgroundColor: Colors.field,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  chipOn: {
    backgroundColor: Colors.brandDeep,
  },
  chipText: {
    ...Typography.captionBold,
    color: Colors.text,
  },
  chipTextOn: {
    color: Colors.white,
  },
}));
