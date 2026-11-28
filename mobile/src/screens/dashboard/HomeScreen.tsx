import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import { useQuery } from '@tanstack/react-query';
import { Button, Card, LoadingView, Screen } from '../../components';
import { useAuth } from '../../context/AuthContext';
import {
  API_BASE_URL,
  fetchDashboardRecentVisits,
  fetchDashboardSummary,
  fetchHealth,
} from '../../services/api';
import { colors, spacing, typography } from '../../theme';
import { RootTabParamList } from '../../types/navigation';

export function HomeScreen() {
  const { user } = useAuth();
  const navigation = useNavigation<BottomTabNavigationProp<RootTabParamList>>();

  const healthQuery = useQuery({
    queryKey: ['health'],
    queryFn: fetchHealth,
    retry: 1,
  });

  const summaryQuery = useQuery({
    queryKey: ['dashboard-summary'],
    queryFn: fetchDashboardSummary,
  });

  const recentQuery = useQuery({
    queryKey: ['dashboard-recent-visits'],
    queryFn: () => fetchDashboardRecentVisits(5),
  });

  const isConnected = !healthQuery.isError && healthQuery.data?.db === 'up';

  return (
    <Screen scroll>
      <Text style={styles.heading}>Welcome, {user?.name ?? 'User'}</Text>
      <Text style={styles.subheading}>Role: {user?.role ?? '-'}</Text>

      <Card>
        <Text style={styles.cardTitle}>Overview</Text>
        {summaryQuery.isLoading ? (
          <LoadingView message="Loading summary..." />
        ) : summaryQuery.data ? (
          <View style={styles.grid}>
            <View style={styles.statBox}>
              <Text style={styles.statValue}>{summaryQuery.data.siteCount}</Text>
              <Text style={styles.statLabel}>Sites</Text>
            </View>
            <View style={styles.statBox}>
              <Text style={styles.statValue}>{summaryQuery.data.buildingCount}</Text>
              <Text style={styles.statLabel}>Buildings</Text>
            </View>
            <View style={styles.statBox}>
              <Text style={styles.statValue}>
                {summaryQuery.data.buildingStatusCounts.COMPLETED}
              </Text>
              <Text style={styles.statLabel}>Completed</Text>
            </View>
            <View style={styles.statBox}>
              <Text style={styles.statValue}>{summaryQuery.data.submittedVisitCount}</Text>
              <Text style={styles.statLabel}>Submitted</Text>
            </View>
          </View>
        ) : null}

        <Button
          title="Browse Sites / Start Visit"
          onPress={() => navigation.navigate('Sites')}
          style={styles.actionBtn}
        />
      </Card>

      <Card>
        <Text style={styles.cardTitle}>Recent Visits</Text>
        {recentQuery.isLoading ? (
          <LoadingView message="Loading recent visits..." />
        ) : !recentQuery.data || recentQuery.data.length === 0 ? (
          <Text style={styles.meta}>No visits recorded yet.</Text>
        ) : (
          recentQuery.data.map((v) => (
            <View key={v.id} style={styles.recentRow}>
              <Text style={styles.recentTitle}>
                {v.building.site.siteCode} / {v.building.buildingCode} — Visit #
                {v.visitNumber} ({v.status})
              </Text>
              <Text style={styles.meta}>
                {v.visitor.name} • {v.overallCompletionPercentage}% complete
              </Text>
            </View>
          ))
        )}
      </Card>

      <Card>
        <Text style={styles.cardTitle}>Backend Connection</Text>
        <View style={styles.statusRow}>
          <View
            style={[
              styles.statusDot,
              isConnected ? styles.dotConnected : styles.dotDisconnected,
            ]}
          />
          <Text
            style={[
              styles.statusText,
              isConnected ? styles.textConnected : styles.textDisconnected,
            ]}
          >
            {isConnected ? 'Server connected' : 'Server unreachable'}
          </Text>
        </View>
        <Text style={styles.meta}>API: {API_BASE_URL}</Text>
        <Button
          title={healthQuery.isFetching ? 'Checking...' : 'Check Connection'}
          onPress={() => void healthQuery.refetch()}
          variant="secondary"
          loading={healthQuery.isFetching}
          style={styles.retryButton}
        />
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  heading: {
    fontSize: typography.title,
    fontWeight: '700',
    color: colors.textPrimary,
    marginBottom: spacing.xs,
  },
  subheading: {
    fontSize: typography.body,
    color: colors.textSecondary,
    marginBottom: spacing.md,
  },
  cardTitle: {
    fontSize: typography.subtitle,
    fontWeight: '600',
    color: colors.textPrimary,
    marginBottom: spacing.sm,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  statBox: {
    width: '47%',
    backgroundColor: colors.background,
    borderRadius: 8,
    padding: spacing.sm,
    alignItems: 'center',
  },
  statValue: {
    fontSize: typography.title,
    fontWeight: '700',
    color: colors.accent,
  },
  statLabel: {
    fontSize: typography.caption,
    color: colors.textSecondary,
  },
  actionBtn: {
    marginTop: spacing.xs,
  },
  recentRow: {
    paddingVertical: spacing.xs,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  recentTitle: {
    fontSize: typography.body,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.sm,
  },
  statusDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    marginRight: spacing.sm,
  },
  dotConnected: {
    backgroundColor: colors.accent,
  },
  dotDisconnected: {
    backgroundColor: colors.error,
  },
  statusText: {
    fontSize: typography.body,
    fontWeight: '700',
  },
  textConnected: {
    color: colors.accent,
  },
  textDisconnected: {
    color: colors.error,
  },
  meta: {
    fontSize: typography.caption,
    color: colors.textSecondary,
    marginBottom: spacing.xs,
  },
  retryButton: {
    marginTop: spacing.sm,
  },
});
