import React from 'react';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import { LoginScreen } from '../screens/auth/LoginScreen';

const mockLogin = jest.fn();

jest.mock('../context/AuthContext', () => ({
  useAuth: () => ({
    login: mockLogin,
    logout: jest.fn(),
    user: null,
    status: 'unauthenticated',
  }),
}));

describe('LoginScreen', () => {
  beforeEach(() => {
    mockLogin.mockReset();
  });

  it('shows inline validation errors when submitting empty/invalid fields', async () => {
    const { getByTestId, findByText } = await render(<LoginScreen />);

    await fireEvent.changeText(getByTestId('login-email-input'), 'not-an-email');
    await fireEvent.press(getByTestId('login-submit-button'));

    expect(await findByText('Enter a valid email address')).toBeTruthy();
    expect(await findByText('Password is required')).toBeTruthy();
    expect(mockLogin).not.toHaveBeenCalled();
  });

  it('calls login with email and password when valid', async () => {
    mockLogin.mockResolvedValueOnce(undefined);
    const { getByTestId } = await render(<LoginScreen />);

    await fireEvent.changeText(getByTestId('login-email-input'), 'admin@solar.local');
    await fireEvent.changeText(getByTestId('login-password-input'), 'Password123!');
    await fireEvent.press(getByTestId('login-submit-button'));

    await waitFor(() => {
      expect(mockLogin).toHaveBeenCalledWith('admin@solar.local', 'Password123!');
    });
  });

  it('trims and lowercases the email, keeps password exact', async () => {
    mockLogin.mockResolvedValueOnce(undefined);
    const { getByTestId } = await render(<LoginScreen />);

    await fireEvent.changeText(getByTestId('login-email-input'), '  Admin@Solar.Local ');
    await fireEvent.changeText(getByTestId('login-password-input'), 'ChangeMe123!');
    await fireEvent.press(getByTestId('login-submit-button'));

    await waitFor(() => {
      expect(mockLogin).toHaveBeenCalledWith('admin@solar.local', 'ChangeMe123!');
    });
  });

  it('toggles password visibility', async () => {
    const { getByTestId, getByText } = await render(<LoginScreen />);

    expect(getByTestId('login-password-input').props.secureTextEntry).toBe(true);
    await fireEvent.press(getByTestId('login-toggle-password'));
    expect(getByTestId('login-password-input').props.secureTextEntry).toBe(false);
    expect(getByText('Hide password')).toBeTruthy();
  });
});
