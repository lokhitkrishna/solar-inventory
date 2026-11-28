import React, { useEffect, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import axios from 'axios';
import {
  Button,
  Card,
  ErrorView,
  Input,
  LoadingView,
  Screen,
} from '../../components';
import { useAuth } from '../../context/AuthContext';
import {
  addExtraObservationRequest,
  deleteObservationRequest,
  getVisitRequest,
  updateObservationRequest,
  updateVisitRequest,
} from '../../services/api';
import { colors, layout, spacing, typography } from '../../theme';
import { SitesStackParamList, VisitsStackParamList } from '../../types/navigation';
import { BuildingStatus, EquipmentType } from '../../types/sites';

type Props = NativeStackScreenProps<
  SitesStackParamList & VisitsStackParamList,
  'ActualProgress'
>;

const PROGRESS_STATUSES: BuildingStatus[] = [
  'NOT_STARTED',
  'IN_PROGRESS',
  'COMPLETED',
  'ON_HOLD',
];

const EXTRA_TYPES: EquipmentType[] = ['MODULE', 'INVERTER', 'ACDB', 'OTHER'];

export function ActualProgressScreen({ route, navigation }: Props) {
  const { visitId } = route.params;
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const [quantities, setQuantities] = useState<Record<string, string>>({});
  const [obsRemarks, setObsRemarks] = useState<Record<string, string>>({});
  const [visitRemarks, setVisitRemarks] = useState('');
  const [progressStatus, setProgressStatus] = useState<BuildingStatus>('IN_PROGRESS');

  const [showExtraForm, setShowExtraForm] = useState(false);
  const [extraType, setExtraType] = useState<EquipmentType>('OTHER');
  const [extraMake, setExtraMake] = useState('');
  const [extraSpec, setExtraSpec] = useState('');
  const [extraQty, setExtraQty] = useState('1');
  const [saveError, setSaveError] = useState<string | null>(null);

  const visitQuery = useQuery({
    queryKey: ['visit', visitId],
    queryFn: () => getVisitRequest(visitId),
  });

  useEffect(() => {
    if (visitQuery.data) {
      const qMap: Record<string, string> = {};
      const rMap: Record<string, string> = {};
      for (const obs of visitQuery.data.observations) {
        qMap[obs.id] = obs.actualQuantity !== null ? String(obs.actualQuantity) : '';
        rMap[obs.id] = obs.remarks ?? '';
      }
      setQuantities(qMap);
      setObsRemarks(rMap);
      setVisitRemarks(visitQuery.data.remarks ?? '');
      setProgressStatus(visitQuery.data.progressStatus);
    }
  }, [visitQuery.data]);

  const addExtraMutation = useMutation({
    mutationFn: () =>
      addExtraObservationRequest(visitId, {
        equipmentType: extraType,
        make: extraMake.trim() || null,
        specification: extraSpec.trim() || null,
        actualQuantity: Math.max(0, Number.parseInt(extraQty || '0', 10) || 0),
      }),
    onSuccess: async () => {
      setShowExtraForm(false);
      setExtraMake('');
      setExtraSpec('');
      setExtraQty('1');
      await queryClient.invalidateQueries({ queryKey: ['visit', visitId] });
    },
  });

  const deleteExtraMutation = useMutation({
    mutationFn: deleteObservationRequest,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['visit', visitId] });
    },
  });

  const saveAllAndReviewMutation = useMutation({
    mutationFn: async () => {
      const visit = visitQuery.data;
      if (!visit) return;

      for (const obs of visit.observations) {
        const rawQty = quantities[obs.id]?.trim() ?? '';
        const parsedQty = rawQty === '' ? null : Number(rawQty);
        if (parsedQty !== null && (!Number.isInteger(parsedQty) || parsedQty < 0)) {
          throw new Error(`Invalid quantity for ${obs.equipmentType}`);
        }
        await updateObservationRequest(obs.id, {
          actualQuantity: parsedQty,
          remarks: obsRemarks[obs.id]?.trim() || null,
        });
      }

      await updateVisitRequest(visitId, {
        progressStatus,
        remarks: visitRemarks.trim() || null,
      });
    },
    onSuccess: async () => {
      setSaveError(null);
      await queryClient.invalidateQueries({ queryKey: ['visit', visitId] });
      await queryClient.invalidateQueries({ queryKey: ['visit-comparison', visitId] });
      navigation.navigate('VisitSummary', { visitId });
    },
    onError: (err) => {
      if (axios.isAxiosError(err)) {
        const msg =
          (err.response?.data as { error?: { message?: string } } | undefined)?.error
            ?.message ?? 'Failed to save progress';
        setSaveError(msg);
      } else if (err instanceof Error) {
        setSaveError(err.message);
      } else {
        setSaveError('Failed to save progress');
      }
    },
  });

  if (visitQuery.isLoading) {
    return (
      <Screen>
        <LoadingView message="Loading visit..." />
      </Screen>
    );
  }

  if (visitQuery.isError || !visitQuery.data) {
    return (
      <Screen>
        <ErrorView
          message="Could not load visit"
          onRetry={() => void visitQuery.refetch()}
        />
      </Screen>
    );
  }

  const visit = visitQuery.data;
  const isEditable = visit.status === 'DRAFT' && visit.visitorId === user?.id;

  return (
    <Screen scroll>
      <Card>
        <Text style={styles.title}>
          Visit #{visit.visitNumber} ({visit.status})
        </Text>
        <Text style={styles.meta}>
          {visit.building?.site.institutionName} • {visit.building?.buildingCode}
        </Text>
        {!isEditable ? (
          <Text style={styles.readOnlyNote}>
            Read-only: only the visiting user can edit a DRAFT visit.
          </Text>
        ) : null}
      </Card>

      {saveError ? <Text style={styles.errorText}>{saveError}</Text> : null}

      {visit.observations.map((obs) => {
        const qtyVal = Number(quantities[obs.id] || '0');
        const isExtra = obs.planItemId === null;
        return (
          <Card key={obs.id} testID={`obs-card-${obs.id}`}>
            <View style={styles.obsHeader}>
              <Text style={styles.obsTitle}>
                {obs.equipmentType} {isExtra ? '(Extra)' : ''}
              </Text>
              <Text style={styles.plannedBadge}>Planned: {obs.plannedQuantity}</Text>
            </View>
            {obs.make || obs.specification ? (
              <Text style={styles.meta}>
                {[obs.make, obs.specification, obs.capacity ? `${obs.capacity} ${obs.capacityUnit ?? ''}` : null]
                  .filter(Boolean)
                  .join(' • ')}
              </Text>
            ) : null}

            <Text style={styles.label}>Actual Quantity</Text>
            <View style={styles.stepperRow}>
              {isEditable ? (
                <Pressable
                  accessibilityRole="button"
                  style={styles.stepperBtn}
                  onPress={() =>
                    setQuantities((prev) => ({
                      ...prev,
                      [obs.id]: String(Math.max(0, (Number.isNaN(qtyVal) ? 0 : qtyVal) - 1)),
                    }))
                  }
                >
                  <Text style={styles.stepperText}>-</Text>
                </Pressable>
              ) : null}

              <View style={styles.qtyWrap}>
                <Input
                  label=""
                  value={quantities[obs.id] ?? ''}
                  onChangeText={(val) =>
                    setQuantities((prev) => ({ ...prev, [obs.id]: val }))
                  }
                  editable={isEditable}
                  keyboardType="number-pad"
                  placeholder="0"
                />
              </View>

              {isEditable ? (
                <Pressable
                  accessibilityRole="button"
                  style={styles.stepperBtn}
                  onPress={() =>
                    setQuantities((prev) => ({
                      ...prev,
                      [obs.id]: String((Number.isNaN(qtyVal) ? 0 : qtyVal) + 1),
                    }))
                  }
                >
                  <Text style={styles.stepperText}>+</Text>
                </Pressable>
              ) : null}
            </View>

            <Input
              label="Item Remarks (optional)"
              value={obsRemarks[obs.id] ?? ''}
              onChangeText={(val) =>
                setObsRemarks((prev) => ({ ...prev, [obs.id]: val }))
              }
              editable={isEditable}
              placeholder="Notes for this equipment"
            />

            {isEditable && isExtra ? (
              <Button
                title="Remove Extra Equipment"
                variant="danger"
                onPress={() =>
                  Alert.alert('Remove Item', 'Delete this extra equipment observation?', [
                    { text: 'Cancel', style: 'cancel' },
                    {
                      text: 'Delete',
                      style: 'destructive',
                      onPress: () => deleteExtraMutation.mutate(obs.id),
                    },
                  ])
                }
              />
            ) : null}
          </Card>
        );
      })}

      {isEditable ? (
        <Button
          title={showExtraForm ? 'Cancel Extra Equipment' : '+ Add Extra Equipment'}
          variant="secondary"
          onPress={() => setShowExtraForm((prev) => !prev)}
          style={styles.extraToggle}
        />
      ) : null}

      {showExtraForm ? (
        <Card>
          <Text style={styles.sectionTitle}>Add Extra Equipment (Unplanned)</Text>
          <View style={styles.chipRow}>
            {EXTRA_TYPES.map((t) => (
              <Pressable
                key={t}
                style={[styles.chip, extraType === t && styles.chipActive]}
                onPress={() => setExtraType(t)}
              >
                <Text style={[styles.chipText, extraType === t && styles.chipTextActive]}>
                  {t}
                </Text>
              </Pressable>
            ))}
          </View>
          <Input label="Make" value={extraMake} onChangeText={setExtraMake} placeholder="Make" />
          <Input
            label="Specification"
            value={extraSpec}
            onChangeText={setExtraSpec}
            placeholder="Details"
          />
          <Input
            label="Actual Quantity"
            value={extraQty}
            onChangeText={setExtraQty}
            keyboardType="number-pad"
          />
          <Button
            title="Add Item"
            loading={addExtraMutation.isPending}
            onPress={() => addExtraMutation.mutate()}
          />
        </Card>
      ) : null}

      <Card>
        <Text style={styles.sectionTitle}>Overall Building Progress</Text>
        <View style={styles.chipRow}>
          {PROGRESS_STATUSES.map((s) => (
            <Pressable
              key={s}
              disabled={!isEditable}
              style={[styles.chip, progressStatus === s && styles.chipActive]}
              onPress={() => setProgressStatus(s)}
            >
              <Text
                style={[styles.chipText, progressStatus === s && styles.chipTextActive]}
              >
                {s.replace('_', ' ')}
              </Text>
            </Pressable>
          ))}
        </View>
        <Input
          label="Visit Remarks"
          value={visitRemarks}
          onChangeText={setVisitRemarks}
          editable={isEditable}
          placeholder="General site observations"
          multiline
        />
      </Card>

      <Card>
        <Text style={styles.sectionTitle}>Site Photos</Text>
        <Button
          title="Capture / View Photos"
          variant="secondary"
          onPress={() =>
            navigation.navigate('VisitPhotos', {
              visitId,
              isEditable,
            })
          }
          testID="visit-photos-button"
        />
      </Card>

      {isEditable ? (
        <Button
          title="Save & Review Summary"
          loading={saveAllAndReviewMutation.isPending}
          onPress={() => saveAllAndReviewMutation.mutate()}
          testID="review-submit-button"
        />
      ) : (
        <Button
          title="View Comparison Summary"
          variant="secondary"
          onPress={() => navigation.navigate('VisitSummary', { visitId })}
        />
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
  readOnlyNote: {
    color: colors.warning,
    fontSize: typography.caption,
    fontWeight: '600',
    marginTop: spacing.xs,
  },
  errorText: {
    color: colors.error,
    fontSize: typography.caption,
    marginBottom: spacing.sm,
  },
  obsHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  obsTitle: {
    fontSize: typography.subtitle,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  plannedBadge: {
    fontSize: typography.caption,
    fontWeight: '700',
    color: colors.accent,
  },
  label: {
    fontSize: typography.caption,
    fontWeight: '600',
    color: colors.textPrimary,
    marginTop: spacing.sm,
    marginBottom: spacing.xs,
  },
  stepperRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  stepperBtn: {
    width: layout.minTapTarget,
    height: layout.minTapTarget,
    borderRadius: layout.borderRadius,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepperText: {
    fontSize: 22,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  qtyWrap: {
    flex: 1,
  },
  extraToggle: {
    marginBottom: spacing.md,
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
});
