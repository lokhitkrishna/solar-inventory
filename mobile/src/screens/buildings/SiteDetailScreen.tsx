import React, { useState } from 'react';
import { Alert, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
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
import {
  archiveSiteRequest,
  createBuildingRequest,
  getSiteRequest,
  listBuildingsRequest,
  updateSiteRequest,
} from '../../services/api';
import { colors, spacing, typography } from '../../theme';
import { SitesStackParamList } from '../../types/navigation';
import { BuildingRecord } from '../../types/sites';

type Props = NativeStackScreenProps<SitesStackParamList, 'SiteDetail'>;

export function SiteDetailScreen({ route, navigation }: Props) {
  const { siteId } = route.params;
  const queryClient = useQueryClient();

  const [showEditSite, setShowEditSite] = useState(false);
  const [editName, setEditName] = useState('');
  const [editCity, setEditCity] = useState('');
  const [editState, setEditState] = useState('');

  const [showAddBuilding, setShowAddBuilding] = useState(false);
  const [buildingCode, setBuildingCode] = useState('');
  const [buildingName, setBuildingName] = useState('');
  const [description, setDescription] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const siteQuery = useQuery({
    queryKey: ['site', siteId],
    queryFn: () => getSiteRequest(siteId),
  });

  const buildingsQuery = useQuery({
    queryKey: ['buildings', siteId],
    queryFn: () => listBuildingsRequest(siteId, { page: 1, pageSize: 100 }),
  });

  const updateSiteMutation = useMutation({
    mutationFn: (payload: { institutionName: string; city: string; state: string }) =>
      updateSiteRequest(siteId, payload),
    onSuccess: async () => {
      setShowEditSite(false);
      await queryClient.invalidateQueries({ queryKey: ['site', siteId] });
      await queryClient.invalidateQueries({ queryKey: ['sites'] });
    },
  });

  const archiveMutation = useMutation({
    mutationFn: () => archiveSiteRequest(siteId),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['sites'] });
      navigation.goBack();
    },
  });

  const createBuildingMutation = useMutation({
    mutationFn: (payload: {
      buildingCode: string;
      buildingName: string;
      description?: string | null;
    }) => createBuildingRequest(siteId, payload),
    onSuccess: async () => {
      setBuildingCode('');
      setBuildingName('');
      setDescription('');
      setFormError(null);
      setShowAddBuilding(false);
      await queryClient.invalidateQueries({ queryKey: ['buildings', siteId] });
      await queryClient.invalidateQueries({ queryKey: ['site', siteId] });
      await queryClient.invalidateQueries({ queryKey: ['sites'] });
    },
    onError: (err) => {
      if (axios.isAxiosError(err)) {
        const msg =
          (err.response?.data as { error?: { message?: string } } | undefined)?.error
            ?.message ?? 'Failed to create building';
        setFormError(msg);
      } else {
        setFormError('Failed to create building');
      }
    },
  });

  const openEditSite = () => {
    if (!siteQuery.data) return;
    setEditName(siteQuery.data.institutionName);
    setEditCity(siteQuery.data.city);
    setEditState(siteQuery.data.state);
    setShowEditSite((prev) => !prev);
  };

  const confirmArchive = () => {
    Alert.alert(
      'Archive Site',
      'Are you sure you want to archive this site? It will be hidden from active lists.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Archive', style: 'destructive', onPress: () => archiveMutation.mutate() },
      ],
    );
  };

  const handleCreateBuilding = () => {
    setFormError(null);
    if (buildingCode.trim().length < 1 || buildingName.trim().length < 2) {
      setFormError('Building code and name are required');
      return;
    }
    createBuildingMutation.mutate({
      buildingCode: buildingCode.trim(),
      buildingName: buildingName.trim(),
      description: description.trim() || null,
    });
  };

  if (siteQuery.isLoading) {
    return (
      <Screen>
        <LoadingView message="Loading site details..." />
      </Screen>
    );
  }

  if (siteQuery.isError || !siteQuery.data) {
    return (
      <Screen>
        <ErrorView
          message="Could not load site details"
          onRetry={() => void siteQuery.refetch()}
        />
      </Screen>
    );
  }

  const site = siteQuery.data;

  const renderBuilding = ({ item }: { item: BuildingRecord }) => (
    <Pressable
      accessibilityRole="button"
      onPress={() =>
        navigation.navigate('BuildingOverview', {
          buildingId: item.id,
          title: `${item.buildingCode} — ${item.buildingName}`,
        })
      }
    >
      <Card>
        <View style={styles.buildingRow}>
          <View style={styles.buildingInfo}>
            <Text style={styles.buildingName}>
              {item.buildingCode} — {item.buildingName}
            </Text>
            <Text style={styles.buildingMeta}>
              Last visit: {item.lastVisitDate ? item.lastVisitDate : 'No visits yet'}
            </Text>
          </View>
          <View style={styles.statusBadge}>
            <Text style={styles.statusText}>{item.status}</Text>
          </View>
        </View>
      </Card>
    </Pressable>
  );

  return (
    <Screen>
      <Card>
        <Text style={styles.title}>{site.institutionName}</Text>
        <Text style={styles.meta}>
          {site.siteCode} • {site.city}, {site.state}
        </Text>
        {site.address ? <Text style={styles.meta}>{site.address}</Text> : null}
        <Text style={styles.meta}>Buildings: {site.buildingCount}</Text>

        <RoleGate roles={['ADMIN']}>
          <View style={styles.adminActions}>
            <Button
              title={showEditSite ? 'Cancel Edit' : 'Edit Site'}
              onPress={openEditSite}
              variant="secondary"
              style={styles.flexButton}
            />
            <Button
              title="Archive"
              onPress={confirmArchive}
              variant="danger"
              loading={archiveMutation.isPending}
              style={styles.flexButton}
            />
          </View>
        </RoleGate>
      </Card>

      {showEditSite ? (
        <Card>
          <Text style={styles.sectionTitle}>Edit Site</Text>
          <Input label="Institution Name" value={editName} onChangeText={setEditName} />
          <Input label="City" value={editCity} onChangeText={setEditCity} />
          <Input label="State" value={editState} onChangeText={setEditState} />
          <Button
            title="Save Changes"
            loading={updateSiteMutation.isPending}
            onPress={() =>
              updateSiteMutation.mutate({
                institutionName: editName.trim(),
                city: editCity.trim(),
                state: editState.trim(),
              })
            }
          />
        </Card>
      ) : null}

      <View style={styles.buildingsHeader}>
        <Text style={styles.sectionTitle}>Buildings</Text>
        <RoleGate roles={['ADMIN']}>
          <Button
            title={showAddBuilding ? 'Cancel' : 'Add Building'}
            onPress={() => setShowAddBuilding((prev) => !prev)}
            variant={showAddBuilding ? 'secondary' : 'primary'}
          />
        </RoleGate>
      </View>

      {showAddBuilding ? (
        <Card>
          <Text style={styles.sectionTitle}>New Building</Text>
          {formError ? <Text style={styles.errorText}>{formError}</Text> : null}
          <Input
            label="Building Code"
            value={buildingCode}
            onChangeText={setBuildingCode}
            placeholder="e.g. B01"
            autoCapitalize="characters"
          />
          <Input
            label="Building Name"
            value={buildingName}
            onChangeText={setBuildingName}
            placeholder="e.g. Main OPD Block"
          />
          <Input
            label="Description (optional)"
            value={description}
            onChangeText={setDescription}
            placeholder="Rooftop details"
          />
          <Button
            title="Create Building"
            onPress={handleCreateBuilding}
            loading={createBuildingMutation.isPending}
          />
        </Card>
      ) : null}

      {buildingsQuery.isLoading ? (
        <LoadingView message="Loading buildings..." />
      ) : buildingsQuery.isError ? (
        <ErrorView
          message="Could not load buildings"
          onRetry={() => void buildingsQuery.refetch()}
        />
      ) : (
        <FlatList
          data={buildingsQuery.data?.items ?? []}
          keyExtractor={(b) => b.id}
          renderItem={renderBuilding}
          refreshing={buildingsQuery.isRefetching}
          onRefresh={() => void buildingsQuery.refetch()}
          ListEmptyComponent={
            <EmptyView
              title="No buildings yet"
              description="Admins can add buildings to this site."
            />
          }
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
  adminActions: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.md,
  },
  flexButton: {
    flex: 1,
  },
  buildingsHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.sm,
  },
  sectionTitle: {
    fontSize: typography.subtitle,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  errorText: {
    color: colors.error,
    fontSize: typography.caption,
    marginBottom: spacing.sm,
  },
  buildingRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.sm,
  },
  buildingInfo: {
    flex: 1,
  },
  buildingName: {
    fontSize: typography.body,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  buildingMeta: {
    fontSize: typography.caption,
    color: colors.textSecondary,
    marginTop: 2,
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
});
