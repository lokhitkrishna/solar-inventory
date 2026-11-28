import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import { PlannedInstallationScreen } from '../screens/buildings/PlannedInstallationScreen';
import * as api from '../services/api';
import { Role } from '../types/auth';

let mockRole: Role = 'ADMIN';

jest.mock('../context/AuthContext', () => ({
  useAuth: () => ({
    user: { id: '1', name: 'Test User', email: 'test@solar.local', role: mockRole },
    status: 'authenticated',
    login: jest.fn(),
    logout: jest.fn(),
  }),
}));

const mockProps = {
  navigation: { navigate: jest.fn() } as never,
  route: {
    key: 'PlannedInstallation',
    name: 'PlannedInstallation',
    params: { buildingId: 'b1', siteId: 's1' },
  } as never,
};

describe('PlannedInstallationScreen', () => {
  beforeEach(() => {
    jest.spyOn(api, 'getCurrentPlanRequest').mockResolvedValue({
      id: 'pv-1',
      buildingId: 'b1',
      version: 1,
      isCurrent: true,
      changeNote: 'Initial',
      createdBy: { id: '1', name: 'Admin' },
      createdAt: '2026-11-27T00:00:00.000Z',
      items: [
        {
          id: 'pi-1',
          planVersionId: 'pv-1',
          equipmentType: 'MODULE',
          make: 'Waaree',
          specification: 'Mono PERC',
          capacity: 580,
          capacityUnit: 'Wp',
          quantity: 250,
          sortOrder: 0,
        },
      ],
      grouped: {
        MODULE: [],
        INVERTER: [],
        ACDB: [],
        OTHER: [],
      },
    });
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('allows ADMIN to add and remove dynamic equipment rows', async () => {
    mockRole = 'ADMIN';
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    const { getByTestId, getAllByTestId, findByTestId } = await render(
      <QueryClientProvider client={queryClient}>
        <PlannedInstallationScreen {...mockProps} />
      </QueryClientProvider>,
    );

    await findByTestId('add-row-MODULE');
    expect(getAllByTestId('plan-row-MODULE')).toHaveLength(1);

    await fireEvent.press(getByTestId('add-row-MODULE'));
    await waitFor(() => {
      expect(getAllByTestId('plan-row-MODULE')).toHaveLength(2);
    });

    await fireEvent.press(getByTestId('remove-row-1'));
    await waitFor(() => {
      expect(getAllByTestId('plan-row-MODULE')).toHaveLength(1);
    });
  });

  it('hides edit and save controls in read-only mode for VISITOR', async () => {
    mockRole = 'VISITOR';
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    const { queryByTestId, findByText } = await render(
      <QueryClientProvider client={queryClient}>
        <PlannedInstallationScreen {...mockProps} />
      </QueryClientProvider>,
    );

    expect(await findByText('Current Plan (v1)')).toBeTruthy();
    expect(queryByTestId('add-row-MODULE')).toBeNull();
    expect(queryByTestId('save-plan-button')).toBeNull();
  });
});
