import React, { useCallback, useEffect, useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import { Button, Card, EmptyView, LoadingView, Screen } from '../../components';
import { getLocalVisits, updateVisitSyncState } from '../../database/db';
import { runSyncQueue } from '../../services/syncEngine';
import { colors, spacing, typography } from '../../theme';
import { LocalVisitRow } from '../../types/sync';

export function SyncQueueScreen() {
  const [visits, setVisits] = useState<LocalVisitRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);

  const loadQueue = useCallback(async () => {
    setLoading(true);
    try {
      const rows = await getLocalVisits();
      setVisits(rows);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadQueue();
  }, [loadQueue]);

  const handleSyncAll = async () => {
    setSyncing(true);
    try {
      const summary = await runSyncQueue();
      if (summary.offline) {
        Alert.alert('Offline', 'Connect to the internet and try again.');
      } else {
        Alert.alert(
          'Sync Complete',
          `Visits synced: ${summary.visitsSynced}, failed: ${summary.visitsFailed}\nPhotos synced: ${summary.photosSynced}, failed: ${summary.photosFailed}`,
        );
      }
      await loadQueue();
    } finally {
      setSyncing(false);
    }
  };

  const handleRetryVisit = async (clientVisitId: string) => {
    await updateVisitSyncState(clientVisitId, 'PENDING_SYNC', { syncError: null });
    await handleSyncAll();
  };

  return (
    <Screen scroll>
      <View style={styles.header}>
        <Text style={styles.heading}>Offline Sync Queue</Text>
        <Button
          title={syncing ? 'Syncing...' : 'Sync Now'}
          loading={syncing}
          onPress={() => void handleSyncAll()}
          testID="sync-now-button"
        />
      </View>

      {loading ? (
        <LoadingView message="Loading local queue..." />
      ) : visits.length === 0 ? (
        <EmptyView
          title="Sync queue is empty"
          description="Offline visits and photos will appear here."
        />
      ) : (
        visits.map((v) => (
          <Card key={v.clientVisitId}>
            <Text style={styles.title}>Visit {v.clientVisitId.slice(0, 8)}...</Text>
            <Text style={styles.meta}>
              State: {v.syncState} • Retries: {v.retryCount}
            </Text>
            {v.syncError ? <Text style={styles.error}>{v.syncError}</Text> : null}
            {v.syncState === 'FAILED' ? (
              <Button
                title="Retry"
                variant="secondary"
                style={styles.retryBtn}
                onPress={() => void handleRetryVisit(v.clientVisitId)}
              />
            ) : null}
          </Card>
        ))
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.md,
  },
  heading: {
    fontSize: typography.title,
    fontWeight: '700',
    color: colors.textPrimary,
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
  error: {
    fontSize: typography.caption,
    color: colors.error,
    marginTop: spacing.xs,
  },
  retryBtn: {
    marginTop: spacing.sm,
  },
});
