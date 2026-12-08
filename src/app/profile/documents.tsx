import { Ionicons } from '@expo/vector-icons';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { useCallback, useEffect, useState } from 'react';
import { Modal, Pressable, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ScreenContainer } from '@/components/common/ScreenContainer';
import { DocumentCard } from '@/components/profile/DocumentCard';
import { ErrorMessage } from '@/components/ui/ErrorMessage';
import { ImagePlaceholder } from '@/components/ui/ImagePlaceholder';
import { Loader } from '@/components/ui/Loader';
import { Colors } from '@/constants/colors';
import { Radius, Spacing } from '@/constants/spacing';
import { createStyles } from '@/constants/theme';
import { Typography } from '@/constants/typography';
import { errorMessage } from '@/services/api';
import * as documentService from '@/services/document.service';
import { AsyncStatus } from '@/types/common';
import { DocumentItem, DocumentType } from '@/types/user';

/** Longest side after resizing; keeps phone photos well under the 1.5 MB upload limit. */
const MAX_IMAGE_SIDE = 1600;

export default function DocumentsScreen() {
  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [previews, setPreviews] = useState<Partial<Record<DocumentType, string>>>({});
  const [status, setStatus] = useState<AsyncStatus>('idle');
  const [error, setError] = useState<string | null>(null);
  const [uploadingType, setUploadingType] = useState<DocumentType | null>(null);
  const [uploadErrors, setUploadErrors] = useState<Partial<Record<DocumentType, string>>>({});
  /** Optional ID types the student chose to add in this visit (shown before they upload). */
  const [added, setAdded] = useState<DocumentType[]>([]);
  const [chooserOpen, setChooserOpen] = useState(false);
  const [viewing, setViewing] = useState<DocumentItem | null>(null);

  const loadPreview = useCallback((document: DocumentItem) => {
    documentService
      .getDocumentImage(document)
      .then((uri) => uri && setPreviews((current) => ({ ...current, [document.type]: uri })))
      .catch(() => undefined);
  }, []);

  const load = useCallback(() => {
    setStatus('loading');
    setError(null);
    documentService
      .getDocuments()
      .then((results) => {
        setDocuments(results);
        setStatus('success');
        results.filter((doc) => doc.uploaded).forEach(loadPreview);
      })
      .catch((err) => {
        setError(errorMessage(err, 'Unable to load your documents. Please try again.'));
        setStatus('error');
      });
  }, [loadPreview]);

  useEffect(() => {
    Promise.resolve().then(load);
  }, [load]);

  async function handleUpload(type: DocumentType) {
    setUploadErrors((current) => ({ ...current, [type]: undefined }));
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      setUploadErrors((current) => ({ ...current, [type]: 'Allow photo access to upload your document.' }));
      return;
    }
    const picked = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1 });
    if (picked.canceled || !picked.assets[0]) return;
    const asset = picked.assets[0];
    if (asset.mimeType && !['image/jpeg', 'image/png', 'image/heic', 'image/heif', 'image/webp'].includes(asset.mimeType)) {
      setUploadErrors((current) => ({ ...current, [type]: 'Only JPEG and PNG images are allowed.' }));
      return;
    }

    setUploadingType(type);
    try {
      // Re-encode as a resized JPEG so large photos fit the upload limit.
      const context = ImageManipulator.manipulate(asset.uri);
      if (Math.max(asset.width, asset.height) > MAX_IMAGE_SIDE) {
        context.resize(asset.width >= asset.height ? { width: MAX_IMAGE_SIDE } : { height: MAX_IMAGE_SIDE });
      }
      const image = await (await context.renderAsync()).saveAsync({ compress: 0.75, format: SaveFormat.JPEG });
      const updated = await documentService.uploadDocument(type, {
        uri: image.uri,
        mimeType: 'image/jpeg',
        fileName: `${type.toLowerCase()}.jpg`,
      });
      setDocuments((current) => current.map((doc) => (doc.type === type ? updated : doc)));
      setPreviews((current) => ({ ...current, [type]: image.uri }));
    } catch (err) {
      setUploadErrors((current) => ({
        ...current,
        [type]: errorMessage(err, 'Something went wrong while uploading your document.'),
      }));
    } finally {
      setUploadingType(null);
    }
  }

  if (status === 'loading' || status === 'idle') return <Loader fullScreen />;
  if (status === 'error') return <ErrorMessage message={error ?? 'Unable to load your documents.'} onRetry={load} />;

  const shown = documents.filter((doc) => doc.primary || doc.uploaded || added.includes(doc.type));
  const addable = documents.filter((doc) => !shown.includes(doc));
  const verified = documents.filter((doc) => doc.verificationStatus === 'VERIFIED').length;
  const rejected = documents.filter((doc) => doc.verificationStatus === 'REJECTED').length;

  return (
    <ScreenContainer title="ID proof" showBackButton scroll>
      <View style={styles.intro}>
        <Ionicons name="shield-checkmark-outline" size={22} color={Colors.primary} />
        <View style={styles.flex}>
          <Text style={styles.introTitle}>
            {rejected > 0
              ? `${rejected} document${rejected > 1 ? 's need' : ' needs'} your attention`
              : verified > 0
                ? 'Your ID is verified'
                : 'Verify your identity'}
          </Text>
          <Text style={styles.introText}>
            Study halls you join can view these documents to confirm who you are. They are never shown publicly.
          </Text>
        </View>
      </View>

      <View style={styles.section}>
        {shown.map((document) => (
          <DocumentCard
            key={document.type}
            document={document}
            previewUri={previews[document.type] ?? null}
            onUpload={() => handleUpload(document.type)}
            onPreview={() => setViewing(document)}
            isUploading={uploadingType === document.type}
            error={uploadErrors[document.type] ?? null}
          />
        ))}

        {addable.length > 0 ? (
          <Pressable
            onPress={() => setChooserOpen(true)}
            accessibilityRole="button"
            style={({ pressed }) => [styles.addAnother, pressed && styles.pressed]}>
            <Ionicons name="add-circle-outline" size={20} color={Colors.primary} />
            <Text style={styles.addAnotherText}>Add another ID</Text>
          </Pressable>
        ) : null}
      </View>

      <Modal visible={chooserOpen} transparent animationType="fade" onRequestClose={() => setChooserOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setChooserOpen(false)}>
          <Pressable style={styles.sheet} onPress={() => undefined}>
            <Text style={styles.sheetTitle}>Choose an ID</Text>
            {addable.map((doc) => (
              <Pressable
                key={doc.type}
                onPress={() => {
                  setAdded((current) => [...current, doc.type]);
                  setChooserOpen(false);
                }}
                accessibilityRole="button"
                style={({ pressed }) => [styles.sheetRow, pressed && styles.pressed]}>
                <Ionicons name="card-outline" size={18} color={Colors.textSecondary} />
                <Text style={styles.sheetRowText}>{doc.label}</Text>
              </Pressable>
            ))}
          </Pressable>
        </Pressable>
      </Modal>

      <Modal visible={viewing != null} animationType="fade" onRequestClose={() => setViewing(null)}>
        <SafeAreaView style={styles.viewer}>
          <View style={styles.viewerBar}>
            <Text style={styles.viewerTitle}>{viewing?.label}</Text>
            <Pressable onPress={() => setViewing(null)} hitSlop={10} accessibilityRole="button" accessibilityLabel="Close">
              <Ionicons name="close" size={26} color={Colors.white} />
            </Pressable>
          </View>
          <View style={styles.flex}>
            <ImagePlaceholder uri={viewing ? (previews[viewing.type] ?? null) : null} icon="card-outline" fit="contain" borderRadius={0} />
          </View>
        </SafeAreaView>
      </Modal>
    </ScreenContainer>
  );
}

const styles = createStyles(() => ({
  flex: {
    flex: 1,
  },
  pressed: {
    opacity: 0.8,
  },
  intro: {
    flexDirection: 'row',
    gap: Spacing.sm,
    padding: Spacing.md,
    borderRadius: Radius.lg,
    backgroundColor: Colors.primaryLight,
    marginBottom: Spacing.md,
  },
  introTitle: {
    ...Typography.bodyBold,
    color: Colors.text,
  },
  introText: {
    ...Typography.caption,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  section: {
    gap: Spacing.md,
    paddingBottom: Spacing.xl,
  },
  addAnother: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 48,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: Colors.border,
  },
  addAnotherText: {
    ...Typography.bodyBold,
    color: Colors.primary,
  },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.4)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: Colors.background,
    borderTopLeftRadius: Radius.lg,
    borderTopRightRadius: Radius.lg,
    padding: Spacing.lg,
    paddingBottom: Spacing.xl,
    gap: 4,
  },
  sheetTitle: {
    ...Typography.h3,
    color: Colors.text,
    marginBottom: Spacing.xs,
  },
  sheetRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingVertical: Spacing.sm,
  },
  sheetRowText: {
    ...Typography.body,
    color: Colors.text,
  },
  viewer: {
    flex: 1,
    backgroundColor: '#000',
  },
  viewerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: Spacing.md,
  },
  viewerTitle: {
    ...Typography.bodyBold,
    color: Colors.white,
  },
}));
