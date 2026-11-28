import React, { useState } from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { Button, Card, EmptyView, ErrorView, LoadingView, Screen } from '../../components';
import { API_BASE_URL, listBuildingsRequest, listSitesRequest } from '../../services/api';
import { colors, layout, spacing, typography } from '../../theme';

export function ReportsScreen() {
  const [selectedSiteId, setSelectedSiteId] = useState<string | null>(null);
  const [selectedBuildingId, setSelectedBuildingId] = useState<string | null>(null);

  const sitesQuery = useQuery({
    queryKey: ['reports-sites'],
    queryFn: () => listSitesRequest({ page: 1, pageSize: 50 }),
  });

  const buildingsQuery = useQuery({
    queryKey: ['reports-buildings', selectedSiteId],
    queryFn: () => listBuildingsRequest(selectedSiteId!, { page: 1, pageSize: 50 }),
    enabled: Boolean(selectedSiteId),
  });

  if (sitesQuery.isLoading) {
    return (
      <Screen>
        <LoadingView message="Loading sites..." />
      </Screen>
    );
  }

  if (sitesQuery.isError) {
    return (
      <Screen>
        <ErrorView
          message="Could not load sites"
          onRetry={() => void sitesQuery.refetch()}
        />
      </Screen>
    );
  }

  const sites = sitesQuery.data?.items ?? [];

  return (
    <Screen scroll>
      <Text style={styles.heading}>Reports & Exports</Text>
      <Text style={styles.meta}>
        For desktop Excel and photo ZIP downloads, you can also use the Web Reports Portal.
      </Text>

      <Card>
        <Text style={styles.sectionTitle}>1. Select Site</Text>
        {sites.length === 0 ? (
          <EmptyView title="No sites available" />
        ) : (
          sites.map((s) => (
            <Pressable
              key={s.id}
              style={[styles.option, selectedSiteId === s.id && styles.optionActive]}
              onPress={() => {
                setSelectedSiteId(s.id);
                setSelectedBuildingId(null);
              }}
            >
              <Text style={styles.optionText}>
                {s.siteCode} — {s.institutionName}
              </Text>
            </Pressable>
          ))
        )}
      </Card>

      {selectedSiteId ? (
        <Card>
          <Text style={styles.sectionTitle}>2. Select Building</Text>
          {buildingsQuery.isLoading ? (
            <LoadingView message="Loading buildings..." />
          ) : (
            (buildingsQuery.data?.items ?? []).map((b) => (
              <Pressable
                key={b.id}
                style={[styles.option, selectedBuildingId === b.id && styles.optionActive]}
                onPress={() => setSelectedBuildingId(b.id)}
              >
                <Text style={styles.optionText}>
                  {b.buildingCode} — {b.buildingName}
                </Text>
              </Pressable>
            ))
          )}
        </Card>
      ) : null}

      {selectedSiteId ? (
        <Card>
          <Text style={styles.sectionTitle}>Export Endpoints</Text>
          <Button
            title="Open Site Excel Report"
            variant="secondary"
            style={styles.btn}
            onPress={() =>
              void Linking.openURL(`${API_BASE_URL}/reports/sites/${selectedSiteId}/excel`)
            }
          />
          {selectedBuildingId ? (
            <View>
              <Button
                title="Open Building Excel Report"
                variant="secondary"
                style={styles.btn}
                onPress={() =>
                  void Linking.openURL(
                    `${API_BASE_URL}/reports/buildings/${selectedBuildingId}/excel`,
                  )
                }
              />
              <Button
                title="Open Building Photos ZIP"
                style={styles.btn}
                onPress={() =>
                  void Linking.openURL(
                    `${API_BASE_URL}/reports/buildings/${selectedBuildingId}/photos`,
                  )
                }
              />
            </View>
          ) : null}
        </Card>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  heading: {
    fontSize: typography.title,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  meta: {
    fontSize: typography.caption,
    color: colors.textSecondary,
    marginBottom: spacing.md,
  },
  sectionTitle: {
    fontSize: typography.subtitle,
    fontWeight: '700',
    color: colors.textPrimary,
    marginBottom: spacing.sm,
  },
  option: {
    minHeight: layout.minTapTarget,
    justifyContent: 'center',
    paddingHorizontal: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: layout.borderRadius,
    marginBottom: spacing.xs,
  },
  optionActive: {
    borderColor: colors.accent,
    backgroundColor: '#E8F5EE',
  },
  optionText: {
    fontSize: typography.body,
    color: colors.textPrimary,
    fontWeight: '600',
  },
  btn: {
    marginBottom: spacing.sm,
  },
});
