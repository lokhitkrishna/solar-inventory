import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { Button, Card, LoadingView, Screen } from '../../components';
import { API_BASE_URL, fetchHealth } from '../../services/api';
import { colors, spacing, typography } from '../../theme';

export function HomeScreen() {
  const { data, isLoading, isError, refetch, isFetching } = useQuery({
    queryKey: ['health'],
    queryFn: fetchHealth,
    retry: 1,
  });

  const isConnected = !isError && data?.db === 'up';

  return (
    <Screen scroll>
      <Text style={styles.heading}>Solar Installation Monitor</Text>
      <Text style={styles.subheading}>Field Verification App</Text>

      <Card>
        <Text style={styles.cardTitle}>Backend Connection</Text>
        {isLoading ? (
          <LoadingView message="Checking server..." />
        ) : (
          <View>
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
            {data?.time ? <Text style={styles.meta}>Server time: {data.time}</Text> : null}
            <Button
              title={isFetching ? 'Checking...' : 'Check Connection'}
              onPress={() => void refetch()}
              variant="secondary"
              loading={isFetching}
              style={styles.retryButton}
            />
          </View>
        )}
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
    marginBottom: spacing.lg,
  },
  cardTitle: {
    fontSize: typography.subtitle,
    fontWeight: '600',
    color: colors.textPrimary,
    marginBottom: spacing.sm,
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
