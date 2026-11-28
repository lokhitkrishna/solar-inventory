import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react-native';
import { HomeScreen } from '../screens/dashboard/HomeScreen';
import * as api from '../services/api';

jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: jest.fn() }),
}));

jest.mock('../context/AuthContext', () => ({
  useAuth: () => ({
    user: { id: '1', name: 'Field Visitor', email: 'v@solar.local', role: 'VISITOR' },
    status: 'authenticated',
    login: jest.fn(),
    logout: jest.fn(),
  }),
}));

describe('HomeScreen', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('renders dashboard summary and server connection status', async () => {
    jest.spyOn(api, 'fetchHealth').mockResolvedValue({
      status: 'ok',
      time: '2026-11-28T00:00:00.000Z',
      db: 'up',
    });
    jest.spyOn(api, 'fetchDashboardSummary').mockResolvedValue({
      siteCount: 1,
      buildingCount: 20,
      buildingStatusCounts: {
        NOT_STARTED: 18,
        IN_PROGRESS: 1,
        COMPLETED: 1,
        ON_HOLD: 0,
      },
      visitCount: 3,
      submittedVisitCount: 2,
      draftVisitCount: 1,
      photoCount: 12,
    });
    jest.spyOn(api, 'fetchDashboardRecentVisits').mockResolvedValue([]);

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    const { findByText } = await render(
      <QueryClientProvider client={queryClient}>
        <HomeScreen />
      </QueryClientProvider>,
    );

    expect(await findByText('Welcome, Field Visitor')).toBeTruthy();
    expect(await findByText('Server connected')).toBeTruthy();
    expect(await findByText('20')).toBeTruthy();
  });
});
