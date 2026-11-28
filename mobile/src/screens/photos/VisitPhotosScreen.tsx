import React, { useEffect, useRef, useState } from 'react';
import { Alert, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as ImageManipulator from 'expo-image-manipulator';
import * as Location from 'expo-location';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button, Card, EmptyView, ErrorView, LoadingView, Screen } from '../../components';
import {
  confirmPhotoRequest,
  deletePhotoRequest,
  listVisitPhotosRequest,
  requestPhotoUploadUrlRequest,
} from '../../services/api';
import { colors, layout, spacing, typography } from '../../theme';
import { SitesStackParamList, VisitsStackParamList } from '../../types/navigation';
import { PhotoCategory } from '../../types/visits';

type Props = NativeStackScreenProps<
  SitesStackParamList & VisitsStackParamList,
  'VisitPhotos'
>;

const CATEGORIES: Array<{ value: PhotoCategory; label: string }> = [
  { value: 'SOLAR_MODULES', label: 'Modules' },
  { value: 'INVERTER', label: 'Inverter' },
  { value: 'ACDB', label: 'ACDB' },
  { value: 'INSTALLATION_AREA', label: 'Area' },
  { value: 'OTHER', label: 'Other' },
];

export function VisitPhotosScreen({ route }: Props) {
  const { visitId, isEditable } = route.params;
  const queryClient = useQueryClient();
  const cameraRef = useRef<CameraView | null>(null);

  const [cameraPermission, requestCameraPermission] = useCameraPermissions();
  const [gpsStatus, setGpsStatus] = useState<{
    granted: boolean;
    latitude: number | null;
    longitude: number | null;
    accuracy: number | null;
    error?: string;
  }>({
    granted: false,
    latitude: null,
    longitude: null,
    accuracy: null,
  });

  const [category, setCategory] = useState<PhotoCategory>('SOLAR_MODULES');
  const [showCamera, setShowCamera] = useState(false);
  const [uploadState, setUploadState] = useState<'idle' | 'uploading' | 'failed'>('idle');
  const [uploadError, setUploadError] = useState<string | null>(null);

  const photosQuery = useQuery({
    queryKey: ['visit-photos', visitId],
    queryFn: () => listVisitPhotosRequest(visitId),
  });

  useEffect(() => {
    let active = true;
    async function loadLocation() {
      try {
        const perm = await Location.requestForegroundPermissionsAsync();
        if (!perm.granted) {
          if (active) {
            setGpsStatus({
              granted: false,
              latitude: null,
              longitude: null,
              accuracy: null,
              error: 'Location permission denied',
            });
          }
          return;
        }
        const pos = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.Balanced,
        });
        if (active) {
          setGpsStatus({
            granted: true,
            latitude: pos.coords.latitude,
            longitude: pos.coords.longitude,
            accuracy: pos.coords.accuracy ?? null,
          });
        }
      } catch {
        if (active) {
          setGpsStatus((prev) => ({ ...prev, error: 'Unable to acquire GPS fix' }));
        }
      }
    }
    if (isEditable) {
      void loadLocation();
    }
    return () => {
      active = false;
    };
  }, [isEditable]);

  const deleteMutation = useMutation({
    mutationFn: deletePhotoRequest,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['visit-photos', visitId] });
    },
  });

  const handleOpenCamera = async () => {
    if (!cameraPermission?.granted) {
      const res = await requestCameraPermission();
      if (!res.granted) {
        Alert.alert('Camera Permission', 'Camera access is required to capture site photos.');
        return;
      }
    }
    setShowCamera(true);
  };

  const handleCaptureAndUpload = async () => {
    if (!cameraRef.current) return;
    setUploadState('uploading');
    setUploadError(null);

    try {
      const captured = await cameraRef.current.takePictureAsync({ quality: 0.8 });
      if (!captured?.uri) {
        throw new Error('Failed to capture photo');
      }

      const manipulated = await ImageManipulator.manipulateAsync(
        captured.uri,
        [{ resize: { width: 1600 } }],
        { compress: 0.75, format: ImageManipulator.SaveFormat.JPEG },
      );

      const fileRes = await fetch(manipulated.uri);
      const blob = await fileRes.blob();
      const fileSize = blob.size > 0 ? blob.size : 500000;

      const { storageKey, uploadUrl } = await requestPhotoUploadUrlRequest(visitId, {
        mimeType: 'image/jpeg',
        fileSize,
        category,
      });

      const uploadRes = await fetch(uploadUrl, {
        method: 'PUT',
        headers: { 'Content-Type': 'image/jpeg' },
        body: blob,
      });

      if (!uploadRes.ok) {
        throw new Error(`Upload failed with status ${uploadRes.status}`);
      }

      await confirmPhotoRequest(visitId, {
        storageKey,
        category,
        latitude: gpsStatus.latitude,
        longitude: gpsStatus.longitude,
        accuracyMeters: gpsStatus.accuracy,
        capturedAt: new Date().toISOString(),
        fileSize,
        mimeType: 'image/jpeg',
        width: manipulated.width,
        height: manipulated.height,
      });

      setUploadState('idle');
      setShowCamera(false);
      await queryClient.invalidateQueries({ queryKey: ['visit-photos', visitId] });
    } catch (err) {
      setUploadState('failed');
      setUploadError(err instanceof Error ? err.message : 'Photo upload failed');
    }
  };

  const photos = photosQuery.data ?? [];

  return (
    <Screen scroll>
      <Card>
        <Text style={styles.title}>Visit Photos ({photos.length})</Text>
        {isEditable ? (
          <Text style={styles.meta}>
            GPS:{' '}
            {gpsStatus.latitude !== null && gpsStatus.longitude !== null
              ? `${gpsStatus.latitude.toFixed(5)}, ${gpsStatus.longitude.toFixed(5)} (±${Math.round(gpsStatus.accuracy ?? 0)}m)`
              : gpsStatus.error ?? 'Acquiring GPS...'}
          </Text>
        ) : null}
        {gpsStatus.accuracy !== null && gpsStatus.accuracy > 50 ? (
          <Text style={styles.warningText}>
            Low GPS accuracy (±{Math.round(gpsStatus.accuracy)}m). Move to an open area if possible.
          </Text>
        ) : null}
      </Card>

      {isEditable ? (
        <Card>
          <Text style={styles.sectionTitle}>Category</Text>
          <View style={styles.chipRow}>
            {CATEGORIES.map((c) => (
              <Pressable
                key={c.value}
                style={[styles.chip, category === c.value && styles.chipActive]}
                onPress={() => setCategory(c.value)}
              >
                <Text style={[styles.chipText, category === c.value && styles.chipTextActive]}>
                  {c.label}
                </Text>
              </Pressable>
            ))}
          </View>

          {uploadError ? <Text style={styles.errorText}>{uploadError}</Text> : null}

          {showCamera ? (
            <View>
              <CameraView ref={cameraRef} style={styles.camera} facing="back" />
              <View style={styles.cameraActions}>
                <Button
                  title="Cancel"
                  variant="secondary"
                  style={styles.flexButton}
                  onPress={() => setShowCamera(false)}
                />
                <Button
                  title={uploadState === 'uploading' ? 'Uploading...' : 'Capture & Upload'}
                  loading={uploadState === 'uploading'}
                  style={styles.flexButton}
                  onPress={() => void handleCaptureAndUpload()}
                />
              </View>
            </View>
          ) : (
            <Button
              title="Open Camera"
              onPress={() => void handleOpenCamera()}
              testID="open-camera-button"
            />
          )}
        </Card>
      ) : null}

      {photosQuery.isLoading ? (
        <LoadingView message="Loading photos..." />
      ) : photosQuery.isError ? (
        <ErrorView
          message="Could not load photos"
          onRetry={() => void photosQuery.refetch()}
        />
      ) : photos.length === 0 ? (
        <EmptyView
          title="No photos captured yet"
          description="Tap Open Camera to capture GPS-tagged site photos."
        />
      ) : (
        photos.map((photo) => (
          <Card key={photo.id}>
            <Image source={{ uri: photo.downloadUrl }} style={styles.thumbnail} />
            <Text style={styles.photoCategory}>{photo.category}</Text>
            <Text style={styles.meta}>
              Captured: {new Date(photo.capturedAt).toLocaleString()}
            </Text>
            {photo.latitude !== null && photo.longitude !== null ? (
              <Text style={styles.meta}>
                GPS: {photo.latitude.toFixed(5)}, {photo.longitude.toFixed(5)}
                {photo.accuracyMeters !== null ? ` (±${Math.round(photo.accuracyMeters)}m)` : ''}
              </Text>
            ) : null}
            {isEditable ? (
              <Button
                title="Delete Photo"
                variant="danger"
                style={styles.deleteButton}
                onPress={() => deleteMutation.mutate(photo.id)}
              />
            ) : null}
          </Card>
        ))
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: {
    fontSize: typography.title,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  meta: {
    fontSize: typography.caption,
    color: colors.textSecondary,
    marginTop: 2,
  },
  warningText: {
    fontSize: typography.caption,
    color: colors.warning,
    fontWeight: '600',
    marginTop: spacing.xs,
  },
  errorText: {
    fontSize: typography.caption,
    color: colors.error,
    marginBottom: spacing.sm,
  },
  sectionTitle: {
    fontSize: typography.subtitle,
    fontWeight: '700',
    color: colors.textPrimary,
    marginBottom: spacing.sm,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
    marginBottom: spacing.md,
  },
  chip: {
    minHeight: layout.minTapTarget,
    paddingHorizontal: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: layout.borderRadius,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
  },
  chipActive: {
    borderColor: colors.accent,
    backgroundColor: '#E8F5EE',
  },
  chipText: {
    color: colors.textSecondary,
    fontSize: 12,
    fontWeight: '600',
  },
  chipTextActive: {
    color: colors.accent,
  },
  camera: {
    height: 320,
    borderRadius: layout.borderRadius,
    overflow: 'hidden',
    marginBottom: spacing.sm,
  },
  cameraActions: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  flexButton: {
    flex: 1,
  },
  thumbnail: {
    width: '100%',
    height: 200,
    borderRadius: layout.borderRadius,
    backgroundColor: colors.border,
    marginBottom: spacing.sm,
  },
  photoCategory: {
    fontSize: typography.body,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  deleteButton: {
    marginTop: spacing.sm,
  },
});
