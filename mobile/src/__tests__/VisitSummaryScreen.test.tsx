import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react-native';
import { VisitSummaryScreen } from '../screens/visits/VisitSummaryScreen';
import * as api from '../services/api';
import { VisitComparisonDetail } from '../types/visits';

let mockUserId = 'visitor-1';

jest.mock('../context/AuthContext', () => ({
  useAuth: () => ({
    user: { id: mockUserId, name: 'Visitor 1', email: 'v1@solar.local', role: 'VISITOR' },
    status: 'authenticated',
    login: jest.fn(),
    logout: jest.fn(),
  }),
}));

const mockProps = {
  navigation: { goBack: jest.fn() } as never,
  route: {
    key: 'VisitSummary',
    name: 'VisitSummary',
    params: { visitId: 'visit-1' },
  } as never,
};

const baseComparison: VisitComparisonDetail = {
  visitId: 'visit-1',
  visitNumber: 1,
  visitDate: '2026-11-28T00:00:00.000Z',
  status: 'DRAFT',
  progressStatus: 'IN_PROGRESS',
  visitor: { id: 'visitor-1', name: 'Visitor 1' },
  building: {
    id: 'b-1',
    buildingCode: 'B01',
    buildingName: 'Block 1',
    site: { id: 's-1', siteCode: 'KGMU', institutionName: 'KGMU Lucknow' },
  },
  planVersion: { id: 'pv-1', version: 1 },
  totalPlanned: 100,
  totalActual: 60,
  totalRemaining: 40,
  overallCompletionPercentage: 60,
  items: [
    {
      observationId: 'obs-1',
      planItemId: 'pi-1',
      isExtra: false,
      equipmentType: 'MODULE',
      make: 'Waaree',
      specification: null,
      capacity: 580,
      capacityUnit: 'Wp',
      plannedQuantity: 100,
      actualQuantity: 60,
      remainingQuantity: 40,
      completionPercentage: 60,
      remarks: null,
    },
  ],
};

describe('VisitSummaryScreen', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('shows completion % and Submit button for owner DRAFT visit', async () => {
    mockUserId = 'visitor-1';
    jest.spyOn(api, 'getVisitComparisonRequest').mockResolvedValue(baseComparison);

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    const { findByText, queryByTestId } = await render(
      <QueryClientProvider client={queryClient}>
        <VisitSummaryScreen {...mockProps} />
      </QueryClientProvider>,
    );

    expect(await findByText('Completion: 60% (60 / 100)')).toBeTruthy();
    expect(queryByTestId('submit-visit-button')).toBeTruthy();
  });

  it('hides Submit button when visit is already SUBMITTED', async () => {
    mockUserId = 'visitor-1';
    jest.spyOn(api, 'getVisitComparisonRequest').mockResolvedValue({
      ...baseComparison,
      status: 'SUBMITTED',
    });

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    const { findByText, queryByTestId } = await render(
      <QueryClientProvider client={queryClient}>
        <VisitSummaryScreen {...mockProps} />
      </QueryClientProvider>,
    );

    expect(await findByText('Visit #1 • SUBMITTED')).toBeTruthy();
    expect(queryByTestId('submit-visit-button')).toBeNull();
  });
});
