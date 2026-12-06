import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import axios from 'axios';
import { z } from 'zod';
import { Button, Card, Input, Screen } from '../../components';
import { useAuth } from '../../context/AuthContext';
import { colors, layout, spacing, typography } from '../../theme';

const loginFormSchema = z.object({
  email: z
    .string()
    .trim()
    .email('Enter a valid email address')
    .transform((v) => v.toLowerCase()),
  password: z.string().min(1, 'Password is required'),
});

type LoginFormValues = z.infer<typeof loginFormSchema>;

export function LoginScreen() {
  const { login } = useAuth();
  const [serverError, setServerError] = useState<string | null>(null);
  const [forgotNotice, setForgotNotice] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const {
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginFormSchema),
    defaultValues: {
      email: '',
      password: '',
    },
  });

  const onSubmit = async (values: LoginFormValues) => {
    setServerError(null);
    try {
      await login(values.email, values.password);
    } catch (err) {
      if (axios.isAxiosError(err)) {
        const msg =
          (err.response?.data as { error?: { message?: string } } | undefined)?.error
            ?.message ?? 'Unable to sign in. Please check your connection.';
        setServerError(msg);
      } else {
        setServerError('Unable to sign in. Please try again.');
      }
    }
  };

  return (
    <Screen scroll style={styles.screen}>
      <View style={styles.header}>
        <View style={styles.badge}>
          <Text style={styles.badgeText}>SOLAR</Text>
        </View>
        <Text style={styles.title}>Solar Installation Monitor</Text>
        <Text style={styles.subtitle}>Sign in to verify site progress</Text>
      </View>

      <Card>
        {serverError ? (
          <View style={styles.errorBanner} testID="login-server-error">
            <Text style={styles.errorBannerText}>{serverError}</Text>
          </View>
        ) : null}

        <Controller
          control={control}
          name="email"
          render={({ field: { onChange, onBlur, value } }) => (
            <Input
              label="Email"
              placeholder="name@example.com"
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="email-address"
              value={value}
              onBlur={onBlur}
              onChangeText={onChange}
              error={errors.email?.message}
              testID="login-email-input"
            />
          )}
        />

        <Controller
          control={control}
          name="password"
          render={({ field: { onChange, onBlur, value } }) => (
            <Input
              label="Password"
              placeholder="Enter your password"
              secureTextEntry={!showPassword}
              autoCapitalize="none"
              autoCorrect={false}
              value={value}
              onBlur={onBlur}
              onChangeText={onChange}
              error={errors.password?.message}
              testID="login-password-input"
            />
          )}
        />

        <Pressable
          accessibilityRole="button"
          onPress={() => setShowPassword((prev) => !prev)}
          style={styles.forgotButton}
          testID="login-toggle-password"
        >
          <Text style={styles.forgotText}>
            {showPassword ? 'Hide password' : 'Show password'}
          </Text>
        </Pressable>

        <Button
          title="Sign In"
          onPress={() => void handleSubmit(onSubmit)()}
          loading={isSubmitting}
          testID="login-submit-button"
        />

        <Pressable
          accessibilityRole="button"
          onPress={() => setForgotNotice((prev) => !prev)}
          style={styles.forgotButton}
        >
          <Text style={styles.forgotText}>Forgot password?</Text>
        </Pressable>

        {forgotNotice ? (
          <Text style={styles.forgotNotice}>
            Contact your administrator to reset your password.
          </Text>
        ) : null}
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  screen: {
    justifyContent: 'center',
  },
  header: {
    alignItems: 'center',
    marginBottom: spacing.lg,
  },
  badge: {
    backgroundColor: colors.accent,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: layout.borderRadius,
    marginBottom: spacing.sm,
  },
  badgeText: {
    color: colors.accentText,
    fontWeight: '700',
    fontSize: typography.caption,
    letterSpacing: 1,
  },
  title: {
    fontSize: typography.title,
    fontWeight: '700',
    color: colors.textPrimary,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: typography.body,
    color: colors.textSecondary,
    marginTop: spacing.xs,
    textAlign: 'center',
  },
  errorBanner: {
    backgroundColor: '#FDECEA',
    borderColor: colors.error,
    borderWidth: 1,
    borderRadius: layout.borderRadius,
    padding: spacing.sm,
    marginBottom: spacing.md,
  },
  errorBannerText: {
    color: colors.error,
    fontSize: typography.caption,
    fontWeight: '600',
  },
  forgotButton: {
    minHeight: layout.minTapTarget,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: spacing.sm,
  },
  forgotText: {
    color: colors.textSecondary,
    fontSize: typography.caption,
    fontWeight: '600',
  },
  forgotNotice: {
    color: colors.textSecondary,
    fontSize: typography.caption,
    textAlign: 'center',
    marginTop: spacing.xs,
  },
});
