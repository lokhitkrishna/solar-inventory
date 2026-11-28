import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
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
import { getBuildingOverviewRequest, updateBuildingRequest } from '../../services/api';
import { colors, spacing, typography } from '../../theme';
import { SitesStackParamList } from '../../types/navigation';

type Props = NativeStackScreenProps<SitesStackParamList, 'BuildingOverview'>;

export function BuildingOverviewScreen({ route, navigation }: Props) {
  const { buildingId } = route.params;
  const queryClient = useQueryClient();

  const [showEdit, setShowEdit] = useState(false);
  const [editName, setEditName] = useState('');
  const [editDesc, setEditDesc] = useState('');

  const overviewQuery = useQuery({
    queryKey: ['building-overview', buildingId],
    queryFn: () => getBuildingOverviewRequest(buildingId),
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

  const { building, site, plan } = overviewQuery.data;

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

      <Card>
        <Text style={styles.sectionTitle}>Visit History</Text>
        <EmptyView
          title="No visits yet"
          description="Submitted and draft visits will appear here."
        />
      </Card>

      <Button
        title="Start New Visit (Available in Phase 5)"
        onPress={() => undefined}
        disabled
      />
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
});
