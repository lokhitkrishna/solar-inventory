import React from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useQuery } from '@tanstack/react-query';
import { Card, EmptyView, ErrorView, LoadingView, Screen } from '../../components';
import { getPlanHistoryRequest } from '../../services/api';
import { colors, spacing, typography } from '../../theme';
import { SitesStackParamList } from '../../types/navigation';
import { PlanHistoryEntry } from '../../types/sites';

type Props = NativeStackScreenProps<SitesStackParamList, 'PlanHistory'>;

export function PlanHistoryScreen({ route, navigation }: Props) {
  const { buildingId, siteId } = route.params;

  const historyQuery = useQuery({
    queryKey: ['plan-history', buildingId],
    queryFn: () => getPlanHistoryRequest(buildingId),
  });

  if (historyQuery.isLoading) {
    return (
      <Screen>
        <LoadingView message="Loading plan history..." />
      </Screen>
    );
  }

  if (historyQuery.isError) {
    return (
      <Screen>
        <ErrorView
          message="Could not load plan history"
          onRetry={() => void historyQuery.refetch()}
        />
      </Screen>
    );
  }

  const renderItem = ({ item }: { item: PlanHistoryEntry }) => (
    <Pressable
      accessibilityRole="button"
      onPress={() =>
        navigation.navigate('PlannedInstallation', {
          buildingId,
          siteId,
          readOnlyVersion: item.version,
          title: `Plan v${item.version}`,
        })
      }
    >
      <Card>
        <View style={styles.row}>
          <Text style={styles.version}>Version {item.version}</Text>
          {item.isCurrent ? (
            <View style={styles.currentBadge}>
              <Text style={styles.currentText}>CURRENT</Text>
            </View>
          ) : null}
        </View>
        <Text style={styles.meta}>
          By {item.createdBy.name} • {new Date(item.createdAt).toLocaleString()}
        </Text>
        {item.changeNote ? <Text style={styles.note}>{item.changeNote}</Text> : null}
        <Text style={styles.counts}>
          Modules: {item.quantityByType.MODULE} • Inverters: {item.quantityByType.INVERTER} •
          ACDB: {item.quantityByType.ACDB} • Other: {item.quantityByType.OTHER}
        </Text>
      </Card>
    </Pressable>
  );

  return (
    <Screen>
      <FlatList
        data={historyQuery.data ?? []}
        keyExtractor={(item) => item.id}
        renderItem={renderItem}
        ListEmptyComponent={
          <EmptyView
            title="No plan versions yet"
            description="Once a planned installation is saved, versions will appear here."
          />
        }
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  version: {
    fontSize: typography.subtitle,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  currentBadge: {
    backgroundColor: '#E8F5EE',
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: 6,
  },
  currentText: {
    color: colors.accent,
    fontSize: 12,
    fontWeight: '700',
  },
  meta: {
    fontSize: typography.caption,
    color: colors.textSecondary,
    marginTop: 4,
  },
  note: {
    fontSize: typography.body,
    color: colors.textPrimary,
    marginTop: spacing.xs,
  },
  counts: {
    fontSize: typography.caption,
    color: colors.textSecondary,
    marginTop: spacing.xs,
    fontWeight: '600',
  },
});
