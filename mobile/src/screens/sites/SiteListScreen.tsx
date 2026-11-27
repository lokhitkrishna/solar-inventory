import React, { useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';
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
import { createSiteRequest, listSitesRequest } from '../../services/api';
import { colors, layout, spacing, typography } from '../../theme';
import { SitesStackParamList } from '../../types/navigation';
import { SiteRecord, SiteStatus } from '../../types/sites';

type Props = NativeStackScreenProps<SitesStackParamList, 'SiteList'>;

const STATUS_FILTERS: Array<SiteStatus | 'ALL'> = ['ALL', 'ACTIVE', 'COMPLETED', 'INACTIVE'];

export function SiteListScreen({ navigation }: Props) {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<SiteStatus | 'ALL'>('ALL');
  const [showAddForm, setShowAddForm] = useState(false);

  const [siteCode, setSiteCode] = useState('');
  const [institutionName, setInstitutionName] = useState('');
  const [city, setCity] = useState('');
  const [stateName, setStateName] = useState('');
  const [address, setAddress] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const sitesQuery = useInfiniteQuery({
    queryKey: ['sites', { search: search.trim(), status: statusFilter }],
    initialPageParam: 1,
    queryFn: ({ pageParam }) =>
      listSitesRequest({
        page: pageParam,
        pageSize: 20,
        search: search.trim() || undefined,
        status: statusFilter === 'ALL' ? undefined : statusFilter,
      }),
    getNextPageParam: (lastPage) => {
      const loaded = lastPage.page * lastPage.pageSize;
      return loaded < lastPage.total ? lastPage.page + 1 : undefined;
    },
  });

  const createMutation = useMutation({
    mutationFn: createSiteRequest,
    onSuccess: async () => {
      setSiteCode('');
      setInstitutionName('');
      setCity('');
      setStateName('');
      setAddress('');
      setFormError(null);
      setShowAddForm(false);
      await queryClient.invalidateQueries({ queryKey: ['sites'] });
    },
    onError: (err) => {
      if (axios.isAxiosError(err)) {
        const msg =
          (err.response?.data as { error?: { message?: string } } | undefined)?.error
            ?.message ?? 'Failed to create site';
        setFormError(msg);
      } else {
        setFormError('Failed to create site');
      }
    },
  });

  const handleCreateSite = () => {
    setFormError(null);
    if (siteCode.trim().length < 2) {
      setFormError('Site code must be at least 2 characters');
      return;
    }
    if (institutionName.trim().length < 2) {
      setFormError('Institution name is required');
      return;
    }
    if (city.trim().length < 2 || stateName.trim().length < 2) {
      setFormError('City and state are required');
      return;
    }
    createMutation.mutate({
      siteCode: siteCode.trim(),
      institutionName: institutionName.trim(),
      city: city.trim(),
      state: stateName.trim(),
      address: address.trim() || null,
    });
  };

  const items: SiteRecord[] = sitesQuery.data?.pages.flatMap((p) => p.items) ?? [];

  const renderSiteCard = ({ item }: { item: SiteRecord }) => (
    <Pressable
      accessibilityRole="button"
      onPress={() =>
        navigation.navigate('SiteDetail', {
          siteId: item.id,
          title: item.institutionName,
        })
      }
    >
      <Card>
        <View style={styles.cardHeader}>
          <View style={styles.cardTitleWrap}>
            <Text style={styles.siteName}>{item.institutionName}</Text>
            <Text style={styles.siteMeta}>
              {item.siteCode} • {item.city}, {item.state}
            </Text>
          </View>
          <View style={styles.statusBadge}>
            <Text style={styles.statusText}>{item.status}</Text>
          </View>
        </View>
        <View style={styles.summaryRow}>
          <Text style={styles.summaryText}>Buildings: {item.buildingCount}</Text>
          <Text style={styles.summaryText}>
            Done: {item.progressSummary.COMPLETED} • Active: {item.progressSummary.IN_PROGRESS}
          </Text>
        </View>
      </Card>
    </Pressable>
  );

  return (
    <Screen>
      <View style={styles.topRow}>
        <Text style={styles.heading}>Sites</Text>
        <RoleGate roles={['ADMIN']}>
          <Button
            title={showAddForm ? 'Cancel' : 'Add Site'}
            onPress={() => setShowAddForm((prev) => !prev)}
            variant={showAddForm ? 'secondary' : 'primary'}
            testID="add-site-toggle"
          />
        </RoleGate>
      </View>

      {showAddForm ? (
        <Card>
          <Text style={styles.formTitle}>New Site</Text>
          {formError ? <Text style={styles.errorText}>{formError}</Text> : null}
          <Input
            label="Site Code"
            value={siteCode}
            onChangeText={setSiteCode}
            placeholder="e.g. KGMU"
            autoCapitalize="characters"
          />
          <Input
            label="Institution Name"
            value={institutionName}
            onChangeText={setInstitutionName}
            placeholder="e.g. KGMU Lucknow"
          />
          <Input label="City" value={city} onChangeText={setCity} placeholder="Lucknow" />
          <Input
            label="State"
            value={stateName}
            onChangeText={setStateName}
            placeholder="Uttar Pradesh"
          />
          <Input
            label="Address (optional)"
            value={address}
            onChangeText={setAddress}
            placeholder="Street address"
          />
          <Button
            title="Create Site"
            onPress={handleCreateSite}
            loading={createMutation.isPending}
          />
        </Card>
      ) : null}

      <Input
        label="Search Sites"
        placeholder="Search by institution, code, or city"
        value={search}
        onChangeText={setSearch}
        testID="site-search-input"
      />

      <View style={styles.filterRow}>
        {STATUS_FILTERS.map((s) => (
          <Pressable
            key={s}
            accessibilityRole="button"
            onPress={() => setStatusFilter(s)}
            style={[styles.filterChip, statusFilter === s && styles.filterChipActive]}
          >
            <Text
              style={[
                styles.filterChipText,
                statusFilter === s && styles.filterChipTextActive,
              ]}
            >
              {s}
            </Text>
          </Pressable>
        ))}
      </View>

      {sitesQuery.isLoading ? (
        <LoadingView message="Loading sites..." />
      ) : sitesQuery.isError ? (
        <ErrorView
          message="Could not load sites"
          onRetry={() => void sitesQuery.refetch()}
        />
      ) : (
        <FlatList
          data={items}
          keyExtractor={(item) => item.id}
          renderItem={renderSiteCard}
          refreshing={sitesQuery.isRefetching && !sitesQuery.isFetchingNextPage}
          onRefresh={() => void sitesQuery.refetch()}
          onEndReached={() => {
            if (sitesQuery.hasNextPage && !sitesQuery.isFetchingNextPage) {
              void sitesQuery.fetchNextPage();
            }
          }}
          onEndReachedThreshold={0.4}
          ListEmptyComponent={
            <EmptyView
              title="No sites found"
              description="Try adjusting your search or filter."
            />
          }
          ListFooterComponent={
            sitesQuery.isFetchingNextPage ? <LoadingView message="Loading more..." /> : undefined
          }
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.sm,
  },
  heading: {
    fontSize: typography.title,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  formTitle: {
    fontSize: typography.subtitle,
    fontWeight: '600',
    color: colors.textPrimary,
    marginBottom: spacing.sm,
  },
  errorText: {
    color: colors.error,
    fontSize: typography.caption,
    marginBottom: spacing.sm,
  },
  filterRow: {
    flexDirection: 'row',
    gap: spacing.xs,
    marginBottom: spacing.md,
  },
  filterChip: {
    flex: 1,
    minHeight: layout.minTapTarget,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: layout.borderRadius,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
  },
  filterChipActive: {
    borderColor: colors.accent,
    backgroundColor: '#E8F5EE',
  },
  filterChipText: {
    color: colors.textSecondary,
    fontSize: 12,
    fontWeight: '600',
  },
  filterChipTextActive: {
    color: colors.accent,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: spacing.sm,
  },
  cardTitleWrap: {
    flex: 1,
  },
  siteName: {
    fontSize: typography.subtitle,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  siteMeta: {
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
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: spacing.sm,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  summaryText: {
    fontSize: typography.caption,
    color: colors.textSecondary,
    fontWeight: '600',
  },
});
