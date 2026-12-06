import React from 'react';
import { Text } from 'react-native';
import { render } from '@testing-library/react-native';
import { RoleGate } from '../components/RoleGate';
import { Role } from '../types/auth';

let mockCurrentRole: Role | null = 'ADMIN';

jest.mock('../context/AuthContext', () => ({
  useAuth: () => ({
    user: mockCurrentRole
      ? { id: '1', name: 'Test', email: 'test@solar.local', role: mockCurrentRole }
      : null,
    status: mockCurrentRole ? 'authenticated' : 'unauthenticated',
    login: jest.fn(),
    logout: jest.fn(),
  }),
}));

describe('RoleGate', () => {
  it('renders children when user role is allowed', async () => {
    mockCurrentRole = 'ADMIN';
    const { queryByText } = await render(
      <RoleGate roles={['ADMIN']}>
        <Text>Admin Only Content</Text>
      </RoleGate>,
    );

    expect(queryByText('Admin Only Content')).toBeTruthy();
  });

  it('hides children for USER when only ADMIN is allowed', async () => {
    mockCurrentRole = 'USER';
    const userRender = await render(
      <RoleGate roles={['ADMIN']}>
        <Text>Admin Only Content</Text>
      </RoleGate>,
    );
    expect(userRender.queryByText('Admin Only Content')).toBeNull();
  });
});
