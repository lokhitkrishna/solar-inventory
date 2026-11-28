import React, { useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import axios from 'axios';
import { Button, Card, ErrorView, LoadingView, Screen } from '../../components';
import { useAuth } from '../../context/AuthContext';
import { getVisitComparisonRequest, submitVisitRequest } from '../../services/api';
import { colors, spacing, typography } from '../../theme';
import { SitesStackParamList, VisitsStackParamList } from '../../types/navigation';

type Props = NativeStackScreenProps<
  SitesStackParamList & VisitsStackParamList,
  'VisitSummary'
>;

export function VisitSummaryScreen({ route, navigation }: Props) {
  const { visitId } = route.params;
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [submitError, setSubmitError] = useState<string | null>(null);

  const comparisonQuery = useQuery({
    queryKey: ['visit-comparison', visitId],
    queryFn: () => getVisitComparisonRequest(visitId),
  });

  const submitMutation = useMutation({
    mutationFn: () => submitVisitRequest(visitId),
    onSuccess: async (submitted) => {
      setSubmitError(null);
      await queryClient.invalidateQueries({ queryKey: ['visit', visitId] });
      await queryClient.invalidateQueries({ queryKey: ['visit-comparison', visitId] });
      await queryClient.invalidateQueries({ queryKey: ['visits'] });
      await queryClient.invalidateQueries({
        queryKey: ['building-overview', submitted.buildingId],
      });
      await queryClient.invalidateQueries({
        queryKey: ['building-visits', submitted.buildingId],
      });
      Alert.alert('Visit Submitted', 'This visit is now locked and recorded in history.');
      navigation.goBack();
    },
    onError: (err) => {
      if (axios.isAxiosError(err)) {
        const msg =
          (err.response?.data as { error?: { message?: string } } | undefined)?.error
            ?.message ?? 'Failed to submit visit';
        setSubmitError(msg);
      } else {
        setSubmitError('Failed to submit visit');
      }
    },
  });

  if (comparisonQuery.isLoading) {
    return (
      <Screen>
        <LoadingView message="Loading visit summary..." />
      </Screen>
    );
  }

  if (comparisonQuery.isError || !comparisonQuery.data) {
    return (
      <Screen>
        <ErrorView
          message="Could not load visit summary"
          onRetry={() => void comparisonQuery.refetch()}
        />
      </Screen>
    );
  }

  const data = comparisonQuery.data;
  const canSubmit = data.status === 'DRAFT' && data.visitor.id === user?.id;

  const confirmSubmit = () => {
    Alert.alert(
      'Submit Visit',
      'Once submitted, this visit cannot be edited or deleted. Continue?',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Submit', onPress: () => submitMutation.mutate() },
      ],
    );
  };

  return (
    <Screen scroll>
      <Card>
        <Text style={styles.title}>
          Visit #{data.visitNumber} • {data.status}
        </Text>
        <Text style={styles.meta}>
          {data.building.site.institutionName} — {data.building.buildingCode}
        </Text>
        <Text style={styles.meta}>
          Visitor: {data.visitor.name} • Plan v{data.planVersion.version}
        </Text>
        <Text style={styles.meta}>
          Date: {new Date(data.visitDate).toLocaleDateString()}
        </Text>
        <Text style={styles.completion}>
          Completion: {data.overallCompletionPercentage}% ({data.totalActual} /{' '}
          {data.totalPlanned})
        </Text>
      </Card>

      {submitError ? <Text style={styles.errorText}>{submitError}</Text> : null}

      <Card>
        <Text style={styles.sectionTitle}>Plan vs Actual</Text>
        {data.items.map((item) => (
          <View key={item.observationId} style={styles.row}>
            <View style={styles.rowInfo}>
              <Text style={styles.rowTitle}>
                {item.equipmentType} {item.isExtra ? '(Extra)' : ''}
              </Text>
              <Text style={styles.meta}>
                Planned: {item.plannedQuantity} • Actual: {item.actualQuantity ?? 'Not set'} •
                Remaining: {item.remainingQuantity}
              </Text>
            </View>
            <Text style={styles.pct}>{item.completionPercentage}%</Text>
          </View>
        ))}
      </Card>

      {canSubmit ? (
        <Button
          title="Submit Visit"
          onPress={confirmSubmit}
          loading={submitMutation.isPending}
          testID="submit-visit-button"
        />
      ) : null}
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
  completion: {
    fontSize: typography.subtitle,
    fontWeight: '700',
    color: colors.accent,
    marginTop: spacing.sm,
  },
  errorText: {
    color: colors.error,
    fontSize: typography.caption,
    marginBottom: spacing.sm,
  },
  sectionTitle: {
    fontSize: typography.subtitle,
    fontWeight: '700',
    color: colors.textPrimary,
    marginBottom: spacing.sm,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  rowInfo: {
    flex: 1,
  },
  rowTitle: {
    fontSize: typography.body,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  pct: {
    fontSize: typography.body,
    fontWeight: '700',
    color: colors.accent,
  },
});
