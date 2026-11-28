import React, { useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useQuery } from '@tanstack/react-query';
import { Card, EmptyView, ErrorView, LoadingView, Screen } from '../../components';
import { useAuth } from '../../context/AuthContext';
import { listVisitsRequest } from '../../services/api';
import { colors, layout, spacing, typography } from '../../theme';
import { VisitsStackParamList } from '../../types/navigation';
import { VisitListItem, VisitStatus } from '../../types/visits';

type Props = NativeStackScreenProps<VisitsStackParamList, 'VisitsList'>;

const FILTERS: Array<VisitStatus | 'ALL'> = ['ALL', 'DRAFT', 'SUBMITTED'];

export function VisitsScreen({ navigation }: Props) {
  const { user } = useAuth();
  const [statusFilter, setStatusFilter] = useState<VisitStatus | 'ALL'>('ALL');

  const visitsQuery = useQuery({
    queryKey: ['visits', { status: statusFilter }],
    queryFn: () =>
      listVisitsRequest({
        page: 1,
        pageSize: 50,
        status: statusFilter === 'ALL' ? undefined : statusFilter,
      }),
  });

  const renderItem = ({ item }: { item: VisitListItem }) => {
    const canEdit = item.status === 'DRAFT' && item.visitorId === user?.id;
    return (
      <Pressable
        accessibilityRole="button"
        onPress={() => {
          if (canEdit) {
            navigation.navigate('ActualProgress', { visitId: item.id });
          } else {
            navigation.navigate('VisitSummary', { visitId: item.id });
          }
        }}
      >
        <Card>
          <View style={styles.row}>
            <View style={styles.info}>
              <Text style={styles.title}>
                {item.building.site.siteCode} / {item.building.buildingCode} — Visit #
                {item.visitNumber}
              </Text>
              <Text style={styles.meta}>
                {item.visitor.name} • {new Date(item.visitDate).toLocaleDateString()}
              </Text>
              <Text style={styles.meta}>
                Completion: {item.comparisonSummary.overallCompletionPercentage}%
              </Text>
            </View>
            <View
              style={[
                styles.badge,
                item.status === 'SUBMITTED' ? styles.badgeSubmitted : styles.badgeDraft,
              ]}
            >
              <Text
                style={[
                  styles.badgeText,
                  item.status === 'SUBMITTED'
                    ? styles.badgeTextSubmitted
                    : styles.badgeTextDraft,
                ]}
              >
                {item.status}
              </Text>
            </View>
          </View>
        </Card>
      </Pressable>
    );
  };

  return (
    <Screen>
      <View style={styles.filterRow}>
        {FILTERS.map((f) => (
          <Pressable
            key={f}
            style={[styles.chip, statusFilter === f && styles.chipActive]}
            onPress={() => setStatusFilter(f)}
          >
            <Text style={[styles.chipText, statusFilter === f && styles.chipTextActive]}>
              {f}
            </Text>
          </Pressable>
        ))}
      </View>

      {visitsQuery.isLoading ? (
        <LoadingView message="Loading visits..." />
      ) : visitsQuery.isError ? (
        <ErrorView
          message="Could not load visits"
          onRetry={() => void visitsQuery.refetch()}
        />
      ) : (
        <FlatList
          data={visitsQuery.data?.items ?? []}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          refreshing={visitsQuery.isRefetching}
          onRefresh={() => void visitsQuery.refetch()}
          ListEmptyComponent={
            <EmptyView
              title="No visits yet"
              description="Open a building from the Sites tab to start a visit."
            />
          }
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  filterRow: {
    flexDirection: 'row',
    gap: spacing.xs,
    marginBottom: spacing.md,
  },
  chip: {
    flex: 1,
    minHeight: layout.minTapTarget,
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
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.sm,
  },
  info: {
    flex: 1,
  },
  title: {
    fontSize: typography.body,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  meta: {
    fontSize: typography.caption,
    color: colors.textSecondary,
    marginTop: 2,
  },
  badge: {
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: 6,
  },
  badgeSubmitted: {
    backgroundColor: '#E8F5EE',
  },
  badgeDraft: {
    backgroundColor: '#FEF5E7',
  },
  badgeText: {
    fontSize: 12,
    fontWeight: '700',
  },
  badgeTextSubmitted: {
    color: colors.accent,
  },
  badgeTextDraft: {
    color: colors.warning,
  },
});
