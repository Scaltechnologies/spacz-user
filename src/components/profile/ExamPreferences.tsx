import { Ionicons } from '@expo/vector-icons';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { Colors } from '@/constants/colors';
import { Radius, Spacing } from '@/constants/spacing';
import { Typography } from '@/constants/typography';
import { usePrograms } from '@/hooks/useStudyCentres';
import { errorMessage } from '@/services/api';
import * as profileService from '@/services/profile.service';
import { UserProgram } from '@/types/user';
import { createStyles } from '@/constants/theme';

/** Same limit as registration. */
const MAX_EXAMS = 5;

/**
 * "Exam Preparing For": the student's exams, chosen from GET /api/programs and saved with the
 * /api/users/me/programs endpoints. Home's "For your exam" and exam-based discovery read the same list.
 */
export function ExamPreferences({ startEditing = false }: { startEditing?: boolean }) {
  const { programs, status: programsStatus, error: programsError, refresh: reloadPrograms } = usePrograms();
  const [mine, setMine] = useState<UserProgram[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [editing, setEditing] = useState(startEditing);
  const [draft, setDraft] = useState<number[]>([]);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const load = useCallback(() => {
    setLoadError(null);
    profileService
      .getMyPrograms()
      .then((items) => {
        setMine(items);
        setDraft(items.map((item) => item.programId));
      })
      .catch((err) => setLoadError(errorMessage(err, 'Could not load your exams')));
  }, []);

  useEffect(() => {
    Promise.resolve().then(load);
  }, [load]);

  function toggle(programId: number) {
    setSaveError(null);
    setDraft((current) => {
      if (current.includes(programId)) return current.filter((id) => id !== programId);
      if (current.length >= MAX_EXAMS) {
        setSaveError(`You can choose up to ${MAX_EXAMS} exams.`);
        return current;
      }
      return [...current, programId];
    });
  }

  async function save() {
    if (draft.length === 0) {
      setSaveError('Choose at least one exam.');
      return;
    }
    setSaving(true);
    setSaveError(null);
    try {
      const saved = await profileService.setMyPrograms(draft);
      setMine(saved);
      setDraft(saved.map((item) => item.programId));
      setEditing(false);
    } catch (err) {
      setSaveError(errorMessage(err, 'Could not save your exams'));
      // Re-read what was actually saved so the screen matches the server.
      load();
    } finally {
      setSaving(false);
    }
  }

  function cancel() {
    setDraft((mine ?? []).map((item) => item.programId));
    setSaveError(null);
    setEditing(false);
  }

  const activePrograms = programs.filter((program) => program.active !== false);

  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>Exam Preferences</Text>
      <View style={styles.row}>
        <View style={styles.rowHeader}>
          <Text style={styles.label}>Exam Preparing For</Text>
          {mine == null ? null : editing ? (
            <View style={styles.actions}>
              <Pressable onPress={cancel} disabled={saving} accessibilityRole="button" hitSlop={8}>
                <Text style={styles.cancel}>Cancel</Text>
              </Pressable>
              <Pressable onPress={save} disabled={saving} accessibilityRole="button" hitSlop={8}>
                <Text style={styles.action}>{saving ? 'Saving…' : 'Save'}</Text>
              </Pressable>
            </View>
          ) : (
            <Pressable onPress={() => setEditing(true)} accessibilityRole="button" hitSlop={8}>
              <Text style={styles.action}>{mine.length ? 'Edit' : 'Add'}</Text>
            </Pressable>
          )}
        </View>

        {mine == null && !loadError ? <ActivityIndicator color={Colors.primary} style={styles.loader} /> : null}
        {loadError ? (
          <Pressable onPress={load} accessibilityRole="button">
            <Text style={styles.error}>{loadError} · Tap to retry</Text>
          </Pressable>
        ) : null}

        {mine != null && !editing ? (
          <Text style={styles.value}>
            {mine.length ? mine.map((item) => item.programName).join(', ') : 'Not Provided'}
          </Text>
        ) : null}

        {mine != null && editing ? (
          <>
            <Text style={styles.hint}>Choose up to {MAX_EXAMS}. Study centers for these exams are shown first.</Text>
            {programsStatus === 'loading' || programsStatus === 'idle' ? (
              <ActivityIndicator color={Colors.primary} style={styles.loader} />
            ) : null}
            {programsStatus === 'error' ? (
              <Pressable onPress={reloadPrograms} accessibilityRole="button">
                <Text style={styles.error}>{programsError ?? 'Could not load exams'} · Tap to retry</Text>
              </Pressable>
            ) : null}
            <View style={styles.chips}>
              {activePrograms.map((program) => {
                const selected = draft.includes(program.id);
                return (
                  <Pressable
                    key={program.id}
                    onPress={() => toggle(program.id)}
                    disabled={saving}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: selected, disabled: saving }}
                    style={[styles.chip, selected && styles.chipSelected]}>
                    {selected ? <Ionicons name="checkmark" size={14} color={Colors.white} /> : null}
                    <Text style={[styles.chipLabel, selected && styles.chipLabelSelected]}>{program.name}</Text>
                  </Pressable>
                );
              })}
            </View>
          </>
        ) : null}
        {saveError ? <Text style={styles.error}>{saveError}</Text> : null}
      </View>
    </View>
  );
}

const styles = createStyles(() => ({
  section: {
    marginTop: Spacing.lg,
  },
  sectionTitle: {
    ...Typography.bodyBold,
    color: Colors.text,
  },
  row: {
    paddingVertical: Spacing.sm,
    gap: Spacing.xs,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Colors.divider,
  },
  rowHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  actions: {
    flexDirection: 'row',
    gap: Spacing.md,
  },
  label: {
    ...Typography.caption,
    color: Colors.textSecondary,
  },
  action: {
    ...Typography.captionBold,
    color: Colors.primary,
  },
  cancel: {
    ...Typography.captionBold,
    color: Colors.textSecondary,
  },
  value: {
    ...Typography.bodyBold,
    color: Colors.text,
  },
  hint: {
    ...Typography.small,
    color: Colors.textMuted,
  },
  loader: {
    alignSelf: 'flex-start',
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.xs,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xs,
    borderRadius: Radius.full,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  chipSelected: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  chipLabel: {
    ...Typography.caption,
    color: Colors.text,
  },
  chipLabelSelected: {
    color: Colors.white,
    fontWeight: '600',
  },
  error: {
    ...Typography.caption,
    color: Colors.error,
  },
}));
