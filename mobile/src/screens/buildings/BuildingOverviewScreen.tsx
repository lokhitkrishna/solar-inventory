import React, { useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import axios from 'axios';
import {
  Button,
  Card,
  EmptyView,
  ErrorView,
  Input,
  LoadingView,
  RoleGate,
  Screen,
} from '../../components';
import { useAuth } from '../../context/AuthContext';
import {
  createVisitRequest,
  getBuildingOverviewRequest,
  listBuildingVisitsRequest,
  updateBuildingRequest,
} from '../../services/api';
import { colors, spacing, typography } from '../../theme';
import { SitesStackParamList } from '../../types/navigation';

type Props = NativeStackScreenProps<SitesStackParamList, 'BuildingOverview'>;

export function BuildingOverviewScreen({ route, navigation }: Props) {
  const { buildingId } = route.params;
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const [showEdit, setShowEdit] = useState(false);
  const [editName, setEditName] = useState('');
  const [editDesc, setEditDesc] = useState('');

  const overviewQuery = useQuery({
    queryKey: ['building-overview', buildingId],
    queryFn: () => getBuildingOverviewRequest(buildingId),
  });

  const visitsQuery = useQuery({
    queryKey: ['building-visits', buildingId],
    queryFn: () => listBuildingVisitsRequest(buildingId, { page: 1, pageSize: 20 }),
  });

  const updateMutation = useMutation({
    mutationFn: (payload: { buildingName: string; description: string | null }) =>
      updateBuildingRequest(buildingId, payload),
    onSuccess: async () => {
      setShowEdit(false);
      await queryClient.invalidateQueries({ queryKey: ['building-overview', buildingId] });
      if (overviewQuery.data?.site.id) {
        await queryClient.invalidateQueries({
          queryKey: ['buildings', overviewQuery.data.site.id],
        });
      }
    },
  });

  const startVisitMutation = useMutation({
    mutationFn: () => createVisitRequest({ buildingId }),
    onSuccess: async (visit) => {
      await queryClient.invalidateQueries({ queryKey: ['building-visits', buildingId] });
      await queryClient.invalidateQueries({ queryKey: ['visits'] });
      navigation.navigate('ActualProgress', { visitId: visit.id });
    },
    onError: (err) => {
      const msg = axios.isAxiosError(err)
        ? ((err.response?.data as { error?: { message?: string } } | undefined)?.error
            ?.message ?? 'Could not start visit')
        : 'Could not start visit';
      Alert.alert('Cannot Start Visit', msg);
    },
  });

  if (overviewQuery.isLoading) {
    return (
      <Screen>
        <LoadingView message="Loading building overview..." />
      </Screen>
    );
  }

  if (overviewQuery.isError || !overviewQuery.data) {
    return (
      <Screen>
        <ErrorView
          message="Could not load building overview"
          onRetry={() => void overviewQuery.refetch()}
        />
      </Screen>
    );
  }

  const { building, site, plan, latestVisit } = overviewQuery.data;

  const toggleEdit = () => {
    setEditName(building.buildingName);
    setEditDesc(building.description ?? '');
    setShowEdit((prev) => !prev);
  };

  return (
    <Screen scroll>
      <Card>
        <View style={styles.headerRow}>
          <View style={styles.headerInfo}>
            <Text style={styles.title}>
              {building.buildingCode} — {building.buildingName}
            </Text>
            <Text style={styles.meta}>
              {site.institutionName} ({site.siteCode})
            </Text>
          </View>
          <View style={styles.statusBadge}>
            <Text style={styles.statusText}>{building.status}</Text>
          </View>
        </View>
        {building.description ? (
          <Text style={styles.description}>{building.description}</Text>
        ) : null}

        <RoleGate roles={['ADMIN']}>
          <Button
            title={showEdit ? 'Cancel Edit' : 'Edit Building'}
            onPress={toggleEdit}
            variant="secondary"
            style={styles.editButton}
          />
        </RoleGate>
      </Card>

      {showEdit ? (
        <Card>
          <Text style={styles.sectionTitle}>Edit Building</Text>
          <Input label="Building Name" value={editName} onChangeText={setEditName} />
          <Input label="Description" value={editDesc} onChangeText={setEditDesc} />
          <Button
            title="Save Changes"
            loading={updateMutation.isPending}
            onPress={() =>
              updateMutation.mutate({
                buildingName: editName.trim(),
                description: editDesc.trim() || null,
              })
            }
          />
        </Card>
      ) : null}

      <Card>
        <Text style={styles.sectionTitle}>
          Planned Installation {plan ? `(v${plan.version})` : ''}
        </Text>
        {plan ? (
          <View style={styles.planSummary}>
            {plan.items.map((item) => (
              <Text key={item.id} style={styles.planLine}>
                • {item.equipmentType}: {item.quantity}
                {item.capacity !== null ? ` × ${item.capacity} ${item.capacityUnit ?? ''}` : ''}
                {item.make ? ` (${item.make})` : ''}
              </Text>
            ))}
          </View>
        ) : (
          <Text style={styles.placeholderText}>Not entered yet</Text>
        )}

        <View style={styles.planActions}>
          <Button
            title="View / Edit Plan"
            variant="secondary"
            style={styles.flexButton}
            onPress={() =>
              navigation.navigate('PlannedInstallation', {
                buildingId,
                siteId: site.id,
              })
            }
          />
          <Button
            title="Plan History"
            variant="secondary"
            style={styles.flexButton}
            onPress={() =>
              navigation.navigate('PlanHistory', {
                buildingId,
                siteId: site.id,
              })
            }
          />
        </View>
      </Card>

      {latestVisit ? (
        <Card>
          <Text style={styles.sectionTitle}>Latest Visit (#{latestVisit.visitNumber})</Text>
          <Text style={styles.meta}>
            {latestVisit.visitor.name} • {latestVisit.status} •{' '}
            {latestVisit.overallCompletionPercentage}% complete
          </Text>
        </Card>
      ) : null}

      <Card>
        <Text style={styles.sectionTitle}>Visit History</Text>
        {visitsQuery.isLoading ? (
          <LoadingView message="Loading visits..." />
        ) : !visitsQuery.data || visitsQuery.data.items.length === 0 ? (
          <EmptyView
            title="No visits yet"
            description="Submitted and draft visits will appear here."
          />
        ) : (
          visitsQuery.data.items.map((v) => {
            const canEdit = v.status === 'DRAFT' && v.visitorId === user?.id;
            return (
              <Pressable
                key={v.id}
                style={styles.visitRow}
                onPress={() =>
                  canEdit
                    ? navigation.navigate('ActualProgress', { visitId: v.id })
                    : navigation.navigate('VisitSummary', { visitId: v.id })
                }
              >
                <View>
                  <Text style={styles.visitTitle}>
                    Visit #{v.visitNumber} ({v.status})
                  </Text>
                  <Text style={styles.meta}>
                    {v.visitor.name} • {new Date(v.visitDate).toLocaleDateString()} •{' '}
                    {v.comparisonSummary.overallCompletionPercentage}%
                  </Text>
                </View>
              </Pressable>
            );
          })
        )}
      </Card>

      <RoleGate roles={['ADMIN', 'VISITOR']}>
        <Button
          title="Start New Visit"
          onPress={() => startVisitMutation.mutate()}
          loading={startVisitMutation.isPending}
          disabled={!plan}
          testID="start-new-visit-button"
        />
        {!plan ? (
          <Text style={styles.hintText}>
            Add a planned installation before starting a visit.
          </Text>
        ) : null}
      </RoleGate>
    </Screen>
  );
}

const styles = StyleSheet.create({
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: spacing.sm,
  },
  headerInfo: {
    flex: 1,
  },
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
  description: {
    fontSize: typography.body,
    color: colors.textPrimary,
    marginTop: spacing.sm,
  },
  statusBadge: {
    backgroundColor: '#E8F5EE',
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: 6,
  },
  statusText: {
    color: colors.accent,
    fontSize: 12,
    fontWeight: '700',
  },
  editButton: {
    marginTop: spacing.md,
  },
  sectionTitle: {
    fontSize: typography.subtitle,
    fontWeight: '600',
    color: colors.textPrimary,
    marginBottom: spacing.xs,
  },
  placeholderText: {
    fontSize: typography.body,
    color: colors.textSecondary,
  },
  planSummary: {
    marginBottom: spacing.sm,
  },
  planLine: {
    fontSize: typography.body,
    color: colors.textPrimary,
    marginTop: 4,
  },
  planActions: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  flexButton: {
    flex: 1,
  },
  visitRow: {
    paddingVertical: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  visitTitle: {
    fontSize: typography.body,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  hintText: {
    fontSize: typography.caption,
    color: colors.textSecondary,
    textAlign: 'center',
    marginTop: spacing.xs,
  },
});
