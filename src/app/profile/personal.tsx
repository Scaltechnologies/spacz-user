import { Ionicons } from '@expo/vector-icons';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, Text, TextInput, View } from 'react-native';

import { ScreenContainer } from '@/components/common/ScreenContainer';
import { ExamPreferences } from '@/components/profile/ExamPreferences';
import { SpaczIdCard } from '@/components/profile/SpaczIdCard';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { ErrorMessage } from '@/components/ui/ErrorMessage';
import { ImagePlaceholder } from '@/components/ui/ImagePlaceholder';
import { Loader } from '@/components/ui/Loader';
import { Colors } from '@/constants/colors';
import { Radius, Spacing } from '@/constants/spacing';
import { createStyles } from '@/constants/theme';
import { Typography } from '@/constants/typography';
import { useProfile } from '@/hooks/useProfile';
import { errorMessage } from '@/services/api';
import * as profileService from '@/services/profile.service';
import { User, UserProfilePatch } from '@/types/user';

type EditableField = keyof UserProfilePatch;

interface FieldSpec {
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  placeholder: string;
  keyboard?: 'default' | 'phone-pad';
  maxLength: number;
  /** Returns an error message, or null when the value is acceptable. */
  validate: (value: string) => string | null;
}

const NAME_PATTERN = /^[\p{L}][\p{L} .'-]*$/u;
const PLACE_PATTERN = /^[\p{L}][\p{L} .'-]*$/u;

// Only fields stored by user-service. Email is managed by auth-service and is read-only here.
const FIELDS: Record<EditableField, FieldSpec> = {
  fullName: {
    label: 'Full name',
    icon: 'person-outline',
    placeholder: 'As on your ID',
    maxLength: 80,
    validate: (v) =>
      v.trim().length < 2 ? 'Enter your full name' : !NAME_PATTERN.test(v.trim()) ? 'Use letters, spaces, dots or hyphens only' : null,
  },
  phoneNumber: {
    label: 'Phone number',
    icon: 'call-outline',
    placeholder: '10-digit mobile number',
    keyboard: 'phone-pad',
    maxLength: 14,
    validate: (v) => {
      const digits = v.replace(/\D/g, '').replace(/^91(?=\d{10}$)/, '');
      if (!v.trim()) return null;
      return /^[6-9]\d{9}$/.test(digits) ? null : 'Enter a valid 10-digit Indian mobile number';
    },
  },
  city: {
    label: 'City',
    icon: 'business-outline',
    placeholder: 'e.g. Hyderabad',
    maxLength: 60,
    validate: (v) => (v.trim() && !PLACE_PATTERN.test(v.trim()) ? 'Use letters only' : null),
  },
  state: {
    label: 'State',
    icon: 'map-outline',
    placeholder: 'e.g. Telangana',
    maxLength: 60,
    validate: (v) => (v.trim() && !PLACE_PATTERN.test(v.trim()) ? 'Use letters only' : null),
  },
};

/** Normalises a phone entry to the 10-digit number the backend stores. */
function normalise(field: EditableField, value: string): string {
  if (field !== 'phoneNumber') return value.trim().replace(/\s+/g, ' ');
  const digits = value.replace(/\D/g, '');
  return digits.length === 12 && digits.startsWith('91') ? digits.slice(2) : digits;
}

/** Longest side of the uploaded photo; a 512 px square JPEG is well under the 1.5 MB limit. */
const PHOTO_SIDE = 512;

export default function PersonalInformationScreen() {
  const { section } = useLocalSearchParams<{ section?: string }>();
  const { profile, status, error, refresh, update, setUser } = useProfile();
  const [editingField, setEditingField] = useState<EditableField | null>(null);
  const [draftValue, setDraftValue] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  if (status === 'error') return <ErrorMessage message={error ?? 'Failed to load profile'} onRetry={refresh} />;
  if (status === 'loading' || !profile) return <Loader fullScreen />;

  function startEditing(field: EditableField, currentValue: string | null) {
    setEditingField(field);
    setDraftValue(currentValue ?? '');
    setSaveError(null);
  }

  async function saveField(field: EditableField) {
    const problem = FIELDS[field].validate(draftValue);
    if (problem) {
      setSaveError(problem);
      return;
    }
    setIsSaving(true);
    setSaveError(null);
    try {
      await update({ [field]: normalise(field, draftValue) });
      setEditingField(null);
    } catch (err) {
      setSaveError(errorMessage(err, 'Could not save. Please try again.'));
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <ScreenContainer title="Personal information" showBackButton scroll>
      <PhotoCard user={profile} onSaved={setUser} />

      <SpaczIdCard spaczId={profile.spaczId} />

      <View style={styles.card}>
        {(Object.keys(FIELDS) as EditableField[]).map((field, index) => {
          const spec = FIELDS[field];
          const value = (profile[field] as string | null) || null;
          const isEditing = editingField === field;
          return (
            <View key={field} style={[styles.row, index > 0 && styles.rowDivider]}>
              <Ionicons name={spec.icon} size={18} color={Colors.textSecondary} style={styles.rowIcon} />
              <View style={styles.flex}>
                <Text style={styles.label}>{spec.label}</Text>
                {isEditing ? (
                  <>
                    <TextInput
                      value={draftValue}
                      onChangeText={(text) => {
                        setDraftValue(text);
                        if (saveError) setSaveError(null);
                      }}
                      style={[styles.input, saveError && styles.inputError]}
                      placeholder={spec.placeholder}
                      placeholderTextColor={Colors.textMuted}
                      keyboardType={spec.keyboard ?? 'default'}
                      autoCapitalize={field === 'phoneNumber' ? 'none' : 'words'}
                      maxLength={spec.maxLength}
                      autoFocus
                      returnKeyType="done"
                      onSubmitEditing={() => saveField(field)}
                      accessibilityLabel={spec.label}
                    />
                    {saveError ? <Text style={styles.error}>{saveError}</Text> : null}
                    <View style={styles.editActions}>
                      <Pressable onPress={() => setEditingField(null)} disabled={isSaving} hitSlop={6}>
                        <Text style={styles.cancel}>Cancel</Text>
                      </Pressable>
                      <Pressable onPress={() => saveField(field)} disabled={isSaving} hitSlop={6}>
                        <Text style={styles.action}>{isSaving ? 'Saving…' : 'Save'}</Text>
                      </Pressable>
                    </View>
                  </>
                ) : (
                  <Text style={[styles.value, !value && styles.valueEmpty]}>{value ?? 'Not added'}</Text>
                )}
              </View>
              {!isEditing ? (
                <Pressable
                  onPress={() => startEditing(field, value)}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel={`${value ? 'Edit' : 'Add'} ${spec.label}`}>
                  <Text style={styles.action}>{value ? 'Edit' : 'Add'}</Text>
                </Pressable>
              ) : null}
            </View>
          );
        })}
        <View style={[styles.row, styles.rowDivider]}>
          <Ionicons name="mail-outline" size={18} color={Colors.textSecondary} style={styles.rowIcon} />
          <View style={styles.flex}>
            <Text style={styles.label}>Email</Text>
            <Text style={[styles.value, !profile.email && styles.valueEmpty]}>{profile.email ?? 'Not added'}</Text>
          </View>
          <Ionicons name="lock-closed-outline" size={14} color={Colors.textMuted} accessibilityLabel="Email cannot be changed here" />
        </View>
      </View>

      {/* Opened from Home's "Tell us your exam" card with ?section=exam: start in edit mode. */}
      <ExamPreferences startEditing={section === 'exam'} />
    </ScreenContainer>
  );
}

/** Profile photo: pick → square crop → preview → Save (upload) or Cancel; Remove asks first. */
function PhotoCard({ user, onSaved }: { user: User; onSaved: (user: User) => void }) {
  const [preview, setPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState<'upload' | 'remove' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmRemove, setConfirmRemove] = useState(false);

  async function pick(source: 'library' | 'camera') {
    setError(null);
    const permission =
      source === 'camera'
        ? await ImagePicker.requestCameraPermissionsAsync()
        : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      setError(source === 'camera' ? 'Allow camera access to take a photo.' : 'Allow photo access to choose a picture.');
      return;
    }
    const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 1 };
    const picked = source === 'camera' ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
    if (picked.canceled || !picked.assets[0]) return;
    const asset = picked.assets[0];
    if (asset.mimeType && !['image/jpeg', 'image/png', 'image/heic', 'image/heif', 'image/webp'].includes(asset.mimeType)) {
      setError('Choose a JPEG or PNG photo.');
      return;
    }
    try {
      // Centre-crop to a square (web ignores allowsEditing) and re-encode as a small JPEG.
      const side = Math.min(asset.width, asset.height);
      const context = ImageManipulator.manipulate(asset.uri);
      if (asset.width !== asset.height) {
        context.crop({ originX: (asset.width - side) / 2, originY: (asset.height - side) / 2, width: side, height: side });
      }
      if (side > PHOTO_SIDE) context.resize({ width: PHOTO_SIDE, height: PHOTO_SIDE });
      const image = await (await context.renderAsync()).saveAsync({ compress: 0.8, format: SaveFormat.JPEG });
      setPreview(image.uri);
    } catch {
      setError('Could not read that photo. Try a different one.');
    }
  }

  async function save() {
    if (!preview) return;
    setBusy('upload');
    setError(null);
    try {
      onSaved(await profileService.uploadPhoto({ uri: preview, fileName: 'photo.jpg' }));
      setPreview(null);
    } catch (err) {
      setError(errorMessage(err, 'Could not upload your photo. Check your connection and try again.'));
    } finally {
      setBusy(null);
    }
  }

  async function remove() {
    setBusy('remove');
    setError(null);
    try {
      onSaved(await profileService.removePhoto());
      setConfirmRemove(false);
    } catch (err) {
      setError(errorMessage(err, 'Could not remove your photo.'));
      setConfirmRemove(false);
    } finally {
      setBusy(null);
    }
  }

  const shown = preview ?? user.avatarUrl;
  const initials = user.fullName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('');

  return (
    <View style={styles.photoCard}>
      <View style={styles.avatarWrap}>
        {shown ? (
          <ImagePlaceholder uri={shown} icon="person-outline" borderRadius={48} accessibilityLabel="Profile photo" />
        ) : (
          <View style={styles.initials}>
            <Text style={styles.initialsText}>{initials || '?'}</Text>
          </View>
        )}
        {busy === 'upload' ? (
          <View style={styles.avatarOverlay}>
            <ActivityIndicator color={Colors.white} />
          </View>
        ) : null}
      </View>
      <Text style={styles.photoName} numberOfLines={1}>
        {user.fullName || 'Your name'}
      </Text>

      {preview ? (
        <>
          <Text style={styles.photoHint}>This is how your photo will look.</Text>
          <View style={styles.photoActions}>
            <Button label="Cancel" variant="outline" onPress={() => setPreview(null)} disabled={busy != null} style={styles.flex} />
            <Button label="Save photo" onPress={save} loading={busy === 'upload'} style={styles.flex} />
          </View>
        </>
      ) : (
        <View style={styles.photoActions}>
          <Button
            label={user.avatarUrl ? 'Change photo' : 'Add photo'}
            variant="outline"
            onPress={() => pick('library')}
            icon={<Ionicons name="images-outline" size={16} color={Colors.primary} />}
            style={styles.flex}
          />
          <Pressable
            onPress={() => pick('camera')}
            accessibilityRole="button"
            accessibilityLabel="Take a photo"
            style={({ pressed }) => [styles.iconButton, pressed && styles.pressed]}>
            <Ionicons name="camera-outline" size={18} color={Colors.primary} />
          </Pressable>
          {user.avatarUrl ? (
            <Pressable
              onPress={() => setConfirmRemove(true)}
              accessibilityRole="button"
              accessibilityLabel="Remove photo"
              style={({ pressed }) => [styles.iconButton, pressed && styles.pressed]}>
              <Ionicons name="trash-outline" size={18} color={Colors.error} />
            </Pressable>
          ) : null}
        </View>
      )}
      <Text style={styles.photoRule}>JPEG or PNG · cropped square · visible to study halls you book</Text>
      {error ? <Text style={styles.error}>{error}</Text> : null}

      <ConfirmDialog
        visible={confirmRemove}
        title="Remove profile photo?"
        message="Your initials will be shown instead. You can add a new photo any time."
        confirmLabel="Remove"
        destructive
        loading={busy === 'remove'}
        onConfirm={remove}
        onCancel={() => setConfirmRemove(false)}
      />
    </View>
  );
}

const styles = createStyles(() => ({
  flex: {
    flex: 1,
  },
  pressed: {
    opacity: 0.8,
  },
  photoCard: {
    alignItems: 'center',
    gap: Spacing.xs,
    padding: Spacing.lg,
    borderRadius: Radius.lg,
    backgroundColor: Colors.surface,
    marginBottom: Spacing.md,
  },
  avatarWrap: {
    width: 96,
    height: 96,
    borderRadius: 48,
    overflow: 'hidden',
  },
  avatarOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0,0,0,0.35)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  initials: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.primaryLight,
  },
  initialsText: {
    ...Typography.h2,
    color: Colors.primary,
  },
  photoName: {
    ...Typography.h3,
    color: Colors.text,
    marginTop: Spacing.xs,
  },
  photoHint: {
    ...Typography.caption,
    color: Colors.textSecondary,
  },
  photoActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    alignSelf: 'stretch',
    marginTop: Spacing.xs,
  },
  iconButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  photoRule: {
    ...Typography.small,
    color: Colors.textMuted,
    textAlign: 'center',
  },
  card: {
    marginTop: Spacing.md,
    marginBottom: Spacing.md,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingHorizontal: Spacing.md,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.sm,
    paddingVertical: Spacing.sm,
  },
  rowDivider: {
    borderTopWidth: 1,
    borderTopColor: Colors.divider,
  },
  rowIcon: {
    marginTop: 2,
  },
  label: {
    ...Typography.small,
    color: Colors.textSecondary,
  },
  value: {
    ...Typography.bodyBold,
    color: Colors.text,
    marginTop: 2,
  },
  valueEmpty: {
    color: Colors.textMuted,
    fontWeight: '400',
  },
  action: {
    ...Typography.captionBold,
    color: Colors.primary,
  },
  cancel: {
    ...Typography.captionBold,
    color: Colors.textSecondary,
  },
  editActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: Spacing.lg,
    marginTop: Spacing.xs,
  },
  input: {
    ...Typography.bodyBold,
    color: Colors.text,
    marginTop: 2,
    paddingVertical: 4,
    borderBottomWidth: 1,
    borderBottomColor: Colors.primary,
  },
  inputError: {
    borderBottomColor: Colors.error,
  },
  error: {
    ...Typography.caption,
    color: Colors.error,
    marginTop: 4,
  },
}));
