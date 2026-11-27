import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import axios from 'axios';
import {
  Button,
  Card,
  EmptyView,
  ErrorView,
  Input,
  LoadingView,
  Screen,
} from '../../components';
import {
  createUserRequest,
  listUsersRequest,
  updateUserStatusRequest,
} from '../../services/api';
import { colors, layout, spacing, typography } from '../../theme';
import { Role } from '../../types/auth';

const ROLES: Role[] = ['VISITOR', 'VIEWER', 'ADMIN'];

export function UsersScreen() {
  const queryClient = useQueryClient();
  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<Role>('VISITOR');
  const [formError, setFormError] = useState<string | null>(null);

  const usersQuery = useQuery({
    queryKey: ['users'],
    queryFn: () => listUsersRequest({ page: 1, pageSize: 50 }),
  });

  const createMutation = useMutation({
    mutationFn: createUserRequest,
    onSuccess: async () => {
      setName('');
      setEmail('');
      setPassword('');
      setRole('VISITOR');
      setFormError(null);
      setShowForm(false);
      await queryClient.invalidateQueries({ queryKey: ['users'] });
    },
    onError: (err) => {
      if (axios.isAxiosError(err)) {
        const msg =
          (err.response?.data as { error?: { message?: string } } | undefined)?.error
            ?.message ?? 'Failed to create user';
        setFormError(msg);
      } else {
        setFormError('Failed to create user');
      }
    },
  });

  const statusMutation = useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) =>
      updateUserStatusRequest(id, isActive),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['users'] });
    },
  });

  const handleCreate = () => {
    setFormError(null);
    if (name.trim().length < 2) {
      setFormError('Name must be at least 2 characters');
      return;
    }
    if (!email.includes('@')) {
      setFormError('Enter a valid email address');
      return;
    }
    if (password.length < 8) {
      setFormError('Temporary password must be at least 8 characters');
      return;
    }
    createMutation.mutate({ name: name.trim(), email: email.trim(), password, role });
  };

  return (
    <Screen scroll>
      <View style={styles.headerRow}>
        <Text style={styles.heading}>Users</Text>
        <Button
          title={showForm ? 'Cancel' : 'Add User'}
          onPress={() => setShowForm((prev) => !prev)}
          variant={showForm ? 'secondary' : 'primary'}
        />
      </View>

      {showForm ? (
        <Card>
          <Text style={styles.sectionTitle}>Create User</Text>
          {formError ? <Text style={styles.errorText}>{formError}</Text> : null}

          <Input label="Name" value={name} onChangeText={setName} placeholder="Full name" />
          <Input
            label="Email"
            value={email}
            onChangeText={setEmail}
            placeholder="user@example.com"
            autoCapitalize="none"
            keyboardType="email-address"
          />
          <Input
            label="Temporary Password"
            value={password}
            onChangeText={setPassword}
            placeholder="Minimum 8 characters"
            secureTextEntry
          />

          <Text style={styles.roleLabel}>Role</Text>
          <View style={styles.roleRow}>
            {ROLES.map((r) => (
              <Pressable
                key={r}
                accessibilityRole="button"
                onPress={() => setRole(r)}
                style={[styles.roleChip, role === r && styles.roleChipActive]}
              >
                <Text style={[styles.roleChipText, role === r && styles.roleChipTextActive]}>
                  {r}
                </Text>
              </Pressable>
            ))}
          </View>

          <Button
            title="Create User"
            onPress={handleCreate}
            loading={createMutation.isPending}
          />
        </Card>
      ) : null}

      {usersQuery.isLoading ? <LoadingView message="Loading users..." /> : null}
      {usersQuery.isError ? (
        <ErrorView
          message="Could not load users"
          onRetry={() => void usersQuery.refetch()}
        />
      ) : null}

      {usersQuery.data && usersQuery.data.items.length === 0 ? (
        <EmptyView title="No users found" />
      ) : null}

      {usersQuery.data?.items.map((u) => (
        <Card key={u.id}>
          <View style={styles.userRow}>
            <View style={styles.userInfo}>
              <Text style={styles.userName}>{u.name}</Text>
              <Text style={styles.userEmail}>{u.email}</Text>
              <Text style={styles.userMeta}>
                {u.role} • {u.isActive ? 'Active' : 'Inactive'}
              </Text>
            </View>
            <Button
              title={u.isActive ? 'Deactivate' : 'Activate'}
              variant={u.isActive ? 'danger' : 'secondary'}
              loading={statusMutation.isPending}
              onPress={() =>
                statusMutation.mutate({ id: u.id, isActive: !u.isActive })
              }
            />
          </View>
        </Card>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  headerRow: {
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
  sectionTitle: {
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
  roleLabel: {
    color: colors.textPrimary,
    fontSize: typography.caption,
    fontWeight: '600',
    marginBottom: spacing.xs,
  },
  roleRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  roleChip: {
    flex: 1,
    minHeight: layout.minTapTarget,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: layout.borderRadius,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
  },
  roleChipActive: {
    borderColor: colors.accent,
    backgroundColor: '#E8F5EE',
  },
  roleChipText: {
    color: colors.textSecondary,
    fontWeight: '600',
    fontSize: typography.caption,
  },
  roleChipTextActive: {
    color: colors.accent,
  },
  userRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  userInfo: {
    flex: 1,
  },
  userName: {
    fontSize: typography.body,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  userEmail: {
    fontSize: typography.caption,
    color: colors.textSecondary,
  },
  userMeta: {
    fontSize: typography.caption,
    color: colors.textSecondary,
    marginTop: 2,
  },
});
