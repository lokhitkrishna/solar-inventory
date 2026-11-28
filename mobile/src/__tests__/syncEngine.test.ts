import NetInfo from '@react-native-community/netinfo';

jest.mock('expo-sqlite', () => ({
  openDatabaseAsync: jest.fn(),
}));

import * as db from '../database/db';
import * as api from '../services/api';
import { getExponentialBackoffMs, runSyncQueue } from '../services/syncEngine';

describe('syncEngine (Phase 8B)', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('computes bounded exponential backoff', () => {
    expect(getExponentialBackoffMs(0)).toBe(1000);
    expect(getExponentialBackoffMs(2)).toBe(4000);
    expect(getExponentialBackoffMs(10)).toBe(60000);
  });

  it('returns offline: true without calling API when disconnected', async () => {
    jest.spyOn(NetInfo, 'fetch').mockResolvedValueOnce({
      isConnected: false,
      isInternetReachable: false,
    } as never);

    const summary = await runSyncQueue();
    expect(summary.offline).toBe(true);
    expect(summary.visitsSynced).toBe(0);
  });

  it('processes partial batch outcomes (SYNCED + FAILED) without blocking', async () => {
    jest.spyOn(NetInfo, 'fetch').mockResolvedValueOnce({
      isConnected: true,
      isInternetReachable: true,
    } as never);

    jest.spyOn(db, 'getPendingVisitsForSync').mockResolvedValueOnce([
      {
        clientVisitId: 'cv-ok',
        serverVisitId: null,
        buildingId: 'b1',
        visitorId: 'u1',
        planVersionId: 'pv2',
        visitDate: '2026-11-28T00:00:00.000Z',
        status: 'DRAFT',
        progressStatus: 'IN_PROGRESS',
        remarks: null,
        syncState: 'PENDING_SYNC',
        syncError: null,
        retryCount: 0,
        updatedAt: '2026-11-28T00:00:00.000Z',
      },
      {
        clientVisitId: 'cv-bad',
        serverVisitId: null,
        buildingId: 'b1',
        visitorId: 'u1',
        planVersionId: 'pv1',
        visitDate: '2026-11-28T00:00:00.000Z',
        status: 'DRAFT',
        progressStatus: 'IN_PROGRESS',
        remarks: null,
        syncState: 'PENDING_SYNC',
        syncError: null,
        retryCount: 0,
        updatedAt: '2026-11-28T00:00:00.000Z',
      },
    ]);
    jest.spyOn(db, 'getLocalObservations').mockResolvedValue([]);
    jest.spyOn(db, 'getPendingPhotosForSync').mockResolvedValueOnce([]);
    const updateSpy = jest.spyOn(db, 'updateVisitSyncState').mockResolvedValue(undefined);

    jest.spyOn(api, 'syncVisitsRequest').mockResolvedValueOnce({
      results: [
        { clientVisitId: 'cv-ok', status: 'SYNCED', visitId: 'sv-1', visitNumber: 1 },
        {
          clientVisitId: 'cv-bad',
          status: 'FAILED',
          code: 'PLAN_VERSION_CONFLICT',
          message: 'Plan updated',
        },
      ],
    });

    const summary = await runSyncQueue();
    expect(summary).toEqual({
      offline: false,
      visitsSynced: 1,
      visitsFailed: 1,
      photosSynced: 0,
      photosFailed: 0,
    });
    expect(updateSpy).toHaveBeenCalledWith('cv-ok', 'SYNCED', {
      serverVisitId: 'sv-1',
      syncError: null,
    });
    expect(updateSpy).toHaveBeenCalledWith('cv-bad', 'FAILED', {
      syncError: 'Plan updated',
      incrementRetry: true,
    });
  });
});
