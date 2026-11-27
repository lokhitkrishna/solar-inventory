import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import { SiteListScreen } from '../screens/sites/SiteListScreen';
import * as api from '../services/api';

jest.mock('../context/AuthContext', () => ({
  useAuth: () => ({
    user: { id: '1', name: 'Visitor', email: 'v@solar.local', role: 'VISITOR' },
    status: 'authenticated',
    login: jest.fn(),
    logout: jest.fn(),
  }),
}));

const mockNavigate = jest.fn();
const mockProps = {
  navigation: { navigate: mockNavigate } as never,
  route: { key: 'SiteList', name: 'SiteList' } as never,
};

describe('SiteListScreen', () => {
  it('renders site items and triggers a new query on search input', async () => {
    const spy = jest.spyOn(api, 'listSitesRequest').mockResolvedValue({
      items: [
        {
          id: 'site-1',
          siteCode: 'KGMU',
          institutionName: 'KGMU Lucknow',
          address: null,
          city: 'Lucknow',
          state: 'Uttar Pradesh',
          latitude: null,
          longitude: null,
          status: 'ACTIVE',
          archivedAt: null,
          createdById: '1',
          createdAt: '2026-11-27T00:00:00.000Z',
          updatedAt: '2026-11-27T00:00:00.000Z',
          buildingCount: 20,
          progressSummary: {
            NOT_STARTED: 20,
            IN_PROGRESS: 0,
            COMPLETED: 0,
            ON_HOLD: 0,
          },
        },
      ],
      page: 1,
      pageSize: 20,
      total: 1,
    });

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    const { findByText, getByTestId } = await render(
      <QueryClientProvider client={queryClient}>
        <SiteListScreen {...mockProps} />
      </QueryClientProvider>,
    );

    expect(await findByText('KGMU Lucknow')).toBeTruthy();

    await fireEvent.changeText(getByTestId('site-search-input'), 'KGMU');

    await waitFor(() => {
      expect(spy).toHaveBeenCalledWith(
        expect.objectContaining({ search: 'KGMU', page: 1 }),
      );
    });

    spy.mockRestore();
  });
});
