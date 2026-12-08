import { Ionicons } from '@expo/vector-icons';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { Badge, BadgeTone } from '@/components/ui/Badge';
import { ImagePlaceholder } from '@/components/ui/ImagePlaceholder';
import { Colors } from '@/constants/colors';
import { Radius, Spacing } from '@/constants/spacing';
import { createStyles } from '@/constants/theme';
import { Typography } from '@/constants/typography';
import { DocumentItem } from '@/types/user';
import { formatDisplayDate } from '@/utils/date';

interface DocumentCardProps {
  document: DocumentItem;
  /** The private image loaded with the user's token (data: URI); null while loading. */
  previewUri: string | null;
  onUpload: () => void;
  onPreview?: () => void;
  isUploading?: boolean;
  error?: string | null;
}

const STATUS: Record<NonNullable<DocumentItem['verificationStatus']>, { label: string; tone: BadgeTone }> = {
  PENDING: { label: 'Under review', tone: 'warning' },
  VERIFIED: { label: 'Verified', tone: 'success' },
  REJECTED: { label: 'Rejected', tone: 'error' },
};

export function DocumentCard({ document, previewUri, onUpload, onPreview, isUploading, error }: DocumentCardProps) {
  const status = document.verificationStatus ? STATUS[document.verificationStatus] : null;
  const rejected = document.verificationStatus === 'REJECTED';
  const verified = document.verificationStatus === 'VERIFIED';

  return (
    <View style={[styles.container, rejected && styles.containerRejected]}>
      <View style={styles.headerRow}>
        <View style={styles.flex}>
          <Text style={styles.label}>{document.label}</Text>
          <Text style={styles.hint}>
            {document.uploaded && document.uploadedAt ? `Uploaded ${formatDisplayDate(document.uploadedAt)}` : document.hint}
          </Text>
        </View>
        {status ? <Badge label={status.label} tone={status.tone} /> : null}
      </View>

      {document.uploaded ? (
        <>
          <Pressable
            onPress={onPreview}
            disabled={!onPreview || !previewUri}
            accessibilityRole="imagebutton"
            accessibilityLabel={`View ${document.label}`}
            style={styles.imageWrap}>
            <ImagePlaceholder uri={previewUri} icon="card-outline" fit="contain" />
            {isUploading ? (
              <View style={styles.overlay}>
                <ActivityIndicator color={Colors.white} />
              </View>
            ) : null}
          </Pressable>
          {rejected ? (
            <View style={styles.note}>
              <Ionicons name="alert-circle" size={16} color={Colors.error} />
              <Text style={styles.noteText}>
                {document.reviewNote ? `Reason: ${document.reviewNote}` : 'This document could not be verified.'} Please upload a clearer
                photo.
              </Text>
            </View>
          ) : document.verificationStatus === 'PENDING' ? (
            <Text style={styles.small}>We will let you know once it has been checked.</Text>
          ) : null}
          {!verified ? (
            <Pressable
              onPress={onUpload}
              disabled={isUploading}
              accessibilityRole="button"
              style={({ pressed }) => [styles.reupload, rejected && styles.reuploadStrong, pressed && styles.pressed]}>
              <Ionicons name="refresh" size={15} color={rejected ? Colors.white : Colors.primary} />
              <Text style={[styles.reuploadText, rejected && styles.reuploadTextStrong]}>
                {isUploading ? 'Uploading…' : rejected ? 'Upload again' : 'Replace'}
              </Text>
            </Pressable>
          ) : (
            <Text style={styles.small}>Verified documents cannot be replaced here. Contact support if it has changed.</Text>
          )}
        </>
      ) : (
        <Pressable onPress={onUpload} style={styles.uploadBox} disabled={isUploading} accessibilityRole="button" accessibilityLabel={`Upload ${document.label}`}>
          {isUploading ? <ActivityIndicator color={Colors.primary} /> : <Ionicons name="cloud-upload-outline" size={26} color={Colors.primary} />}
          <Text style={styles.uploadTitle}>{isUploading ? 'Uploading…' : `Upload ${document.label}`}</Text>
          <Text style={styles.uploadHint}>JPEG or PNG · clear, uncropped photo</Text>
        </Pressable>
      )}
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );
}

const styles = createStyles(() => ({
  container: {
    gap: Spacing.xs,
    padding: Spacing.md,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.background,
  },
  containerRejected: {
    borderColor: Colors.error,
  },
  flex: {
    flex: 1,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.sm,
  },
  label: {
    ...Typography.bodyBold,
    color: Colors.text,
  },
  hint: {
    ...Typography.small,
    color: Colors.textSecondary,
  },
  imageWrap: {
    width: '100%',
    height: 170,
    borderRadius: Radius.md,
    overflow: 'hidden',
    backgroundColor: Colors.surfaceAlt,
  },
  overlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(0,0,0,0.35)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  note: {
    flexDirection: 'row',
    gap: 6,
    padding: Spacing.sm,
    borderRadius: Radius.md,
    backgroundColor: Colors.errorLight,
  },
  noteText: {
    ...Typography.caption,
    color: Colors.errorText,
    flex: 1,
  },
  small: {
    ...Typography.small,
    color: Colors.textSecondary,
  },
  reupload: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 40,
    borderRadius: Radius.full,
    borderWidth: 1,
    borderColor: Colors.primary,
  },
  reuploadStrong: {
    backgroundColor: Colors.primary,
  },
  reuploadText: {
    ...Typography.captionBold,
    color: Colors.primary,
  },
  reuploadTextStrong: {
    color: Colors.white,
  },
  pressed: {
    opacity: 0.8,
  },
  uploadBox: {
    width: '100%',
    height: 140,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: Colors.primary,
    backgroundColor: Colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  uploadTitle: {
    ...Typography.captionBold,
    color: Colors.primary,
  },
  uploadHint: {
    ...Typography.small,
    color: Colors.textSecondary,
  },
  error: {
    ...Typography.caption,
    color: Colors.error,
  },
}));
