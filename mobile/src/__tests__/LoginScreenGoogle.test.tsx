import React from 'react';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import { LoginScreen } from '../screens/auth/LoginScreen';

const mockLoginWithGoogle = jest.fn();
let mockAvailable = true;

jest.mock('../context/AuthContext', () => ({
  useAuth: () => ({
    login: jest.fn(),
    loginWithGoogle: mockLoginWithGoogle,
    logout: jest.fn(),
    user: null,
    status: 'unauthenticated',
  }),
}));

jest.mock('../services/googleSignIn', () => {
  class GoogleSignInCancelled extends Error {}
  return {
    GoogleSignInCancelled,
    isGoogleSignInAvailable: () => mockAvailable,
  };
});

describe('LoginScreen Google sign-in', () => {
  beforeEach(() => {
    mockLoginWithGoogle.mockReset();
    mockAvailable = true;
  });

  it('hides the Google button when Google sign-in is unavailable (Expo Go)', async () => {
    mockAvailable = false;
    const { queryByTestId } = await render(<LoginScreen />);
    expect(queryByTestId('login-google-button')).toBeNull();
  });

  it('calls loginWithGoogle when the Google button is pressed', async () => {
    mockLoginWithGoogle.mockResolvedValueOnce(undefined);
    const { getByTestId } = await render(<LoginScreen />);
    await fireEvent.press(getByTestId('login-google-button'));
    await waitFor(() => expect(mockLoginWithGoogle).toHaveBeenCalledTimes(1));
  });

  it('shows the server message when the Google account is not registered', async () => {
    mockLoginWithGoogle.mockRejectedValueOnce(new Error('Google sign-in failed for test'));
    const { getByTestId, findByText } = await render(<LoginScreen />);
    await fireEvent.press(getByTestId('login-google-button'));
    expect(await findByText('Google sign-in failed for test')).toBeTruthy();
  });

  it('shows no error when the user cancels the Google picker', async () => {
    const { GoogleSignInCancelled } = jest.requireMock('../services/googleSignIn');
    mockLoginWithGoogle.mockRejectedValueOnce(new GoogleSignInCancelled());
    const { getByTestId, queryByTestId } = await render(<LoginScreen />);
    await fireEvent.press(getByTestId('login-google-button'));
    await waitFor(() => expect(mockLoginWithGoogle).toHaveBeenCalled());
    expect(queryByTestId('login-server-error')).toBeNull();
  });
});
