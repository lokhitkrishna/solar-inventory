import React, { useEffect, useState } from 'react';
import { Alert, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Controller, useFieldArray, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import axios from 'axios';
import { z } from 'zod';
import { Button, Card, Input, LoadingView, RoleGate, Screen } from '../../components';
import { useRole } from '../../hooks/useRole';
import {
  createPlanRequest,
  getCurrentPlanRequest,
  getPlanVersionRequest,
  listBuildingsRequest,
  revisePlanRequest,
} from '../../services/api';
import { colors, layout, spacing, typography } from '../../theme';
import { SitesStackParamList } from '../../types/navigation';
import { EquipmentType } from '../../types/sites';

type Props = NativeStackScreenProps<SitesStackParamList, 'PlannedInstallation'>;

const SECTIONS: Array<{
  type: EquipmentType;
  label: string;
  defaultUnit: string;
}> = [
  { type: 'MODULE', label: 'Modules', defaultUnit: 'Wp' },
  { type: 'INVERTER', label: 'Inverters', defaultUnit: 'kW' },
  { type: 'ACDB', label: 'ACDB', defaultUnit: 'kW' },
  { type: 'OTHER', label: 'Other equipment', defaultUnit: 'unit' },
];

const formItemSchema = z.object({
  equipmentType: z.enum(['MODULE', 'INVERTER', 'ACDB', 'OTHER']),
  make: z.string(),
  specification: z.string(),
  capacity: z.string(),
  capacityUnit: z.string(),
  quantity: z.string().refine((val) => {
    const num = Number(val);
    return Number.isInteger(num) && num >= 0;
  }, 'Quantity must be >= 0'),
});

const planFormSchema = z.object({
  items: z.array(formItemSchema).min(1, 'Add at least one equipment item'),
});

type PlanFormValues = z.infer<typeof planFormSchema>;

export function PlannedInstallationScreen({ route, navigation }: Props) {
  const { buildingId, siteId, readOnlyVersion } = route.params;
  const queryClient = useQueryClient();
  const { isAdmin } = useRole();
  const isReadOnly = !isAdmin || readOnlyVersion !== undefined;

  const [changeModalVisible, setChangeModalVisible] = useState(false);
  const [changeNote, setChangeNote] = useState('');
  const [changeNoteError, setChangeNoteError] = useState<string | null>(null);
  const [copyModalVisible, setCopyModalVisible] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const planQuery = useQuery({
    queryKey: ['plan', buildingId, readOnlyVersion ?? 'current'],
    queryFn: async () => {
      try {
        if (readOnlyVersion !== undefined) {
          return await getPlanVersionRequest(buildingId, readOnlyVersion);
        }
        return await getCurrentPlanRequest(buildingId);
      } catch (err) {
        if (axios.isAxiosError(err) && err.response?.status === 404) {
          return null;
        }
        throw err;
      }
    },
  });

  const buildingsQuery = useQuery({
    queryKey: ['buildings', siteId, 'copy-source'],
    queryFn: () => listBuildingsRequest(siteId, { page: 1, pageSize: 50 }),
    enabled: copyModalVisible,
  });

  const {
    control,
    handleSubmit,
    reset,
    watch,
    setValue,
    formState: { errors },
  } = useForm<PlanFormValues>({
    resolver: zodResolver(planFormSchema),
    defaultValues: { items: [] },
  });

  const { fields, append, remove } = useFieldArray({
    control,
    name: 'items',
  });

  useEffect(() => {
    if (planQuery.data) {
      reset({
        items: planQuery.data.items.map((item) => ({
          equipmentType: item.equipmentType,
          make: item.make ?? '',
          specification: item.specification ?? '',
          capacity: item.capacity !== null ? String(item.capacity) : '',
          capacityUnit:
            item.capacityUnit ??
            (item.equipmentType === 'MODULE'
              ? 'Wp'
              : item.equipmentType === 'INVERTER'
                ? 'kW'
                : ''),
          quantity: String(item.quantity),
        })),
      });
    } else if (planQuery.data === null) {
      reset({ items: [] });
    }
  }, [planQuery.data, reset]);

  const saveMutation = useMutation({
    mutationFn: async (payload: {
      isRevision: boolean;
      changeNote?: string;
      values: PlanFormValues;
    }) => {
      const items = payload.values.items.map((item, idx) => ({
        equipmentType: item.equipmentType,
        make: item.make.trim() || null,
        specification: item.specification.trim() || null,
        capacity: item.capacity.trim() ? Number(item.capacity) : null,
        capacityUnit: item.capacityUnit.trim() || null,
        quantity: Number(item.quantity),
        sortOrder: idx,
      }));

      if (payload.isRevision) {
        return revisePlanRequest(buildingId, {
          changeNote: payload.changeNote ?? '',
          items,
        });
      }
      return createPlanRequest(buildingId, { items });
    },
    onSuccess: async (saved) => {
      setChangeModalVisible(false);
      setChangeNote('');
      setServerError(null);
      await queryClient.invalidateQueries({ queryKey: ['plan', buildingId] });
      await queryClient.invalidateQueries({ queryKey: ['building-overview', buildingId] });
      await queryClient.invalidateQueries({ queryKey: ['plan-history', buildingId] });

      if (saved.diffSummary) {
        Alert.alert(
          `Saved Version ${saved.version}`,
          `Added: ${saved.diffSummary.added}, Removed: ${saved.diffSummary.removed}, Changed: ${saved.diffSummary.changed}`,
        );
      } else {
        Alert.alert('Plan Saved', `Created planned installation version ${saved.version}.`);
      }
    },
    onError: (err) => {
      if (axios.isAxiosError(err)) {
        const msg =
          (err.response?.data as { error?: { message?: string } } | undefined)?.error
            ?.message ?? 'Failed to save plan';
        setServerError(msg);
      } else {
        setServerError('Failed to save plan');
      }
    },
  });

  const handleCopyFromBuilding = async (sourceBuildingId: string) => {
    try {
      const sourcePlan = await getCurrentPlanRequest(sourceBuildingId);
      reset({
        items: sourcePlan.items.map((item) => ({
          equipmentType: item.equipmentType,
          make: item.make ?? '',
          specification: item.specification ?? '',
          capacity: item.capacity !== null ? String(item.capacity) : '',
          capacityUnit: item.capacityUnit ?? '',
          quantity: String(item.quantity),
        })),
      });
      setCopyModalVisible(false);
    } catch {
      Alert.alert('No Plan Found', 'The selected building does not have a plan yet.');
    }
  };

  const onSavePress = (values: PlanFormValues) => {
    setServerError(null);
    if (planQuery.data) {
      setChangeNoteError(null);
      setChangeModalVisible(true);
    } else {
      saveMutation.mutate({ isRevision: false, values });
    }
  };

  const confirmRevision = () => {
    if (changeNote.trim().length < 2) {
      setChangeNoteError('Please enter a short reason for change');
      return;
    }
    void handleSubmit((values) => {
      saveMutation.mutate({
        isRevision: true,
        changeNote: changeNote.trim(),
        values,
      });
    })();
  };

  if (planQuery.isLoading) {
    return (
      <Screen>
        <LoadingView message="Loading planned installation..." />
      </Screen>
    );
  }

  const watchedItems = watch('items');

  return (
    <Screen scroll>
      <View style={styles.headerRow}>
        <View>
          <Text style={styles.title}>
            {readOnlyVersion !== undefined
              ? `Plan Version ${readOnlyVersion} (Read-only)`
              : planQuery.data
                ? `Current Plan (v${planQuery.data.version})`
                : 'New Planned Installation'}
          </Text>
          {planQuery.data?.changeNote ? (
            <Text style={styles.meta}>Note: {planQuery.data.changeNote}</Text>
          ) : null}
        </View>

        {readOnlyVersion === undefined ? (
          <Button
            title="History"
            variant="secondary"
            onPress={() => navigation.navigate('PlanHistory', { buildingId, siteId })}
          />
        ) : null}
      </View>

      <RoleGate roles={['ADMIN']}>
        {!isReadOnly ? (
          <Button
            title="Copy Plan from Another Building"
            variant="secondary"
            onPress={() => setCopyModalVisible(true)}
            style={styles.copyButton}
          />
        ) : null}
      </RoleGate>

      {serverError ? <Text style={styles.errorText}>{serverError}</Text> : null}
      {errors.items?.message ? (
        <Text style={styles.errorText}>{errors.items.message}</Text>
      ) : null}

      {SECTIONS.map((section) => {
        const sectionIndices = fields
          .map((f, index) => ({ f, index }))
          .filter(({ f }) => f.equipmentType === section.type);

        return (
          <Card key={section.type}>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>{section.label}</Text>
              {!isReadOnly ? (
                <Button
                  title={`+ Add ${section.label}`}
                  variant="secondary"
                  testID={`add-row-${section.type}`}
                  onPress={() =>
                    append({
                      equipmentType: section.type,
                      make: '',
                      specification: '',
                      capacity: '',
                      capacityUnit: section.defaultUnit,
                      quantity: '1',
                    })
                  }
                />
              ) : null}
            </View>

            {sectionIndices.length === 0 ? (
              <Text style={styles.emptySection}>No {section.label.toLowerCase()} added.</Text>
            ) : null}

            {sectionIndices.map(({ f, index }) => {
              const qtyVal = Number(watchedItems?.[index]?.quantity ?? '0');
              return (
                <View key={f.id} style={styles.itemRow} testID={`plan-row-${section.type}`}>
                  <Controller
                    control={control}
                    name={`items.${index}.make`}
                    render={({ field: { onChange, value } }) => (
                      <Input
                        label="Make / Brand"
                        value={value}
                        onChangeText={onChange}
                        editable={!isReadOnly}
                        placeholder="e.g. Waaree"
                      />
                    )}
                  />
                  <Controller
                    control={control}
                    name={`items.${index}.specification`}
                    render={({ field: { onChange, value } }) => (
                      <Input
                        label="Specification"
                        value={value}
                        onChangeText={onChange}
                        editable={!isReadOnly}
                        placeholder="Model / details"
                      />
                    )}
                  />
                  <View style={styles.twoCol}>
                    <View style={styles.col}>
                      <Controller
                        control={control}
                        name={`items.${index}.capacity`}
                        render={({ field: { onChange, value } }) => (
                          <Input
                            label="Capacity"
                            value={value}
                            onChangeText={onChange}
                            editable={!isReadOnly}
                            keyboardType="decimal-pad"
                            placeholder="580"
                          />
                        )}
                      />
                    </View>
                    <View style={styles.col}>
                      <Controller
                        control={control}
                        name={`items.${index}.capacityUnit`}
                        render={({ field: { onChange, value } }) => (
                          <Input
                            label="Unit"
                            value={value}
                            onChangeText={onChange}
                            editable={!isReadOnly}
                            placeholder={section.defaultUnit}
                          />
                        )}
                      />
                    </View>
                  </View>

                  <Text style={styles.qtyLabel}>Quantity</Text>
                  <View style={styles.stepperRow}>
                    {!isReadOnly ? (
                      <Pressable
                        accessibilityRole="button"
                        style={styles.stepperBtn}
                        onPress={() =>
                          setValue(
                            `items.${index}.quantity`,
                            String(Math.max(0, (Number.isNaN(qtyVal) ? 0 : qtyVal) - 1)),
                          )
                        }
                      >
                        <Text style={styles.stepperText}>-</Text>
                      </Pressable>
                    ) : null}

                    <View style={styles.qtyInputWrap}>
                      <Controller
                        control={control}
                        name={`items.${index}.quantity`}
                        render={({ field: { onChange, value } }) => (
                          <Input
                            label=""
                            value={value}
                            onChangeText={onChange}
                            editable={!isReadOnly}
                            keyboardType="number-pad"
                            error={errors.items?.[index]?.quantity?.message}
                          />
                        )}
                      />
                    </View>

                    {!isReadOnly ? (
                      <Pressable
                        accessibilityRole="button"
                        style={styles.stepperBtn}
                        onPress={() =>
                          setValue(
                            `items.${index}.quantity`,
                            String((Number.isNaN(qtyVal) ? 0 : qtyVal) + 1),
                          )
                        }
                      >
                        <Text style={styles.stepperText}>+</Text>
                      </Pressable>
                    ) : null}
                  </View>

                  {!isReadOnly ? (
                    <Button
                      title="Remove"
                      variant="danger"
                      testID={`remove-row-${index}`}
                      onPress={() => remove(index)}
                    />
                  ) : null}
                </View>
              );
            })}
          </Card>
        );
      })}

      {!isReadOnly ? (
        <Button
          title={planQuery.data ? 'Save New Version' : 'Save Planned Installation'}
          onPress={() => void handleSubmit(onSavePress)()}
          loading={saveMutation.isPending}
          testID="save-plan-button"
        />
      ) : null}

      <Modal visible={changeModalVisible} transparent animationType="fade">
        <View style={styles.modalBackdrop}>
          <Card style={styles.modalCard}>
            <Text style={styles.sectionTitle}>Reason for Change</Text>
            <Text style={styles.meta}>
              A new plan version will be created. Previous versions remain preserved.
            </Text>
            <Input
              label="Change Note"
              value={changeNote}
              onChangeText={setChangeNote}
              placeholder="e.g. Updated inverter count after site survey"
              error={changeNoteError ?? undefined}
            />
            <View style={styles.twoCol}>
              <Button
                title="Cancel"
                variant="secondary"
                onPress={() => setChangeModalVisible(false)}
                style={styles.col}
              />
              <Button
                title="Confirm Save"
                onPress={confirmRevision}
                loading={saveMutation.isPending}
                style={styles.col}
              />
            </View>
          </Card>
        </View>
      </Modal>

      <Modal visible={copyModalVisible} transparent animationType="slide">
        <View style={styles.modalBackdrop}>
          <Card style={styles.modalCard}>
            <Text style={styles.sectionTitle}>Copy Plan from Building</Text>
            <ScrollView style={styles.modalList}>
              {buildingsQuery.isLoading ? <LoadingView message="Loading buildings..." /> : null}
              {buildingsQuery.data?.items
                .filter((b) => b.id !== buildingId)
                .map((b) => (
                  <Pressable
                    key={b.id}
                    style={styles.copyItem}
                    onPress={() => void handleCopyFromBuilding(b.id)}
                  >
                    <Text style={styles.copyItemText}>
                      {b.buildingCode} — {b.buildingName}
                    </Text>
                  </Pressable>
                ))}
            </ScrollView>
            <Button
              title="Close"
              variant="secondary"
              onPress={() => setCopyModalVisible(false)}
            />
          </Card>
        </View>
      </Modal>
    </Screen>
  );
}

const styles = StyleSheet.create({
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.md,
    gap: spacing.sm,
  },
  title: {
    fontSize: typography.subtitle,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  meta: {
    fontSize: typography.caption,
    color: colors.textSecondary,
    marginTop: 2,
  },
  copyButton: {
    marginBottom: spacing.md,
  },
  errorText: {
    color: colors.error,
    fontSize: typography.caption,
    marginBottom: spacing.sm,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.sm,
  },
  sectionTitle: {
    fontSize: typography.subtitle,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  emptySection: {
    color: colors.textSecondary,
    fontSize: typography.caption,
  },
  itemRow: {
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: spacing.md,
    marginTop: spacing.sm,
  },
  twoCol: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  col: {
    flex: 1,
  },
  qtyLabel: {
    color: colors.textPrimary,
    fontSize: typography.caption,
    fontWeight: '600',
    marginBottom: spacing.xs,
  },
  stepperRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginBottom: spacing.sm,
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
  qtyInputWrap: {
    flex: 1,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(11, 37, 69, 0.5)',
    justifyContent: 'center',
    padding: spacing.md,
  },
  modalCard: {
    maxHeight: '80%',
  },
  modalList: {
    maxHeight: 300,
    marginVertical: spacing.sm,
  },
  copyItem: {
    minHeight: layout.minTapTarget,
    justifyContent: 'center',
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    paddingVertical: spacing.sm,
  },
  copyItemText: {
    fontSize: typography.body,
    color: colors.textPrimary,
    fontWeight: '600',
  },
});
