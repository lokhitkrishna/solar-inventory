import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Button, Card, RoleGate, Screen } from '../../components';
import { useAuth } from '../../context/AuthContext';
import { colors, spacing, typography } from '../../theme';
import { ProfileStackParamList } from '../../types/navigation';

type Props = NativeStackScreenProps<ProfileStackParamList, 'ProfileHome'>;

export function ProfileScreen({ navigation }: Props) {
  const { user, logout } = useAuth();

  return (
    <Screen scroll>
      <Text style={styles.heading}>Profile</Text>

      <Card>
        <Text style={styles.label}>Name</Text>
        <Text style={styles.value}>{user?.name ?? '-'}</Text>

        <Text style={styles.label}>Email</Text>
        <Text style={styles.value}>{user?.email ?? '-'}</Text>

        <Text style={styles.label}>Role</Text>
        <View style={styles.roleBadge}>
          <Text style={styles.roleText}>{user?.role ?? '-'}</Text>
        </View>
      </Card>

      <Card>
        <Text style={styles.sectionTitle}>Reports & Sync</Text>
        <Button
          title="Reports & Exports"
          onPress={() => navigation.navigate('Reports')}
          variant="secondary"
          style={styles.actionBtn}
        />
        <Button
          title="Offline Sync Queue"
          onPress={() => navigation.navigate('SyncQueue')}
          variant="secondary"
        />
      </Card>

      <RoleGate roles={['ADMIN']}>
        <Card>
          <Text style={styles.sectionTitle}>Administration</Text>
          <Button
            title="Manage Users"
            onPress={() => navigation.navigate('Users')}
            variant="secondary"
            testID="manage-users-button"
          />
        </Card>
      </RoleGate>

      <Button
        title="Logout"
        onPress={() => void logout()}
        variant="danger"
        testID="logout-button"
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  heading: {
    fontSize: typography.title,
    fontWeight: '700',
    color: colors.textPrimary,
    marginBottom: spacing.md,
  },
  label: {
    fontSize: typography.caption,
    color: colors.textSecondary,
    marginTop: spacing.sm,
  },
  value: {
    fontSize: typography.body,
    fontWeight: '600',
    color: colors.textPrimary,
    marginTop: 2,
  },
  roleBadge: {
    alignSelf: 'flex-start',
    backgroundColor: '#E8F5EE',
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: 6,
    marginTop: spacing.xs,
  },
  roleText: {
    color: colors.accent,
    fontWeight: '700',
    fontSize: typography.caption,
  },
  sectionTitle: {
    fontSize: typography.subtitle,
    fontWeight: '600',
    color: colors.textPrimary,
    marginBottom: spacing.sm,
  },
  actionBtn: {
    marginBottom: spacing.sm,
  },
});
