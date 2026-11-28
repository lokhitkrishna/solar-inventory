import {
  getDatabase,
  getLocalObservations,
  getLocalPhotosForVisit,
  getLocalVisits,
  getPendingVisitsForSync,
  resetDbCacheForTests,
  saveLocalPhoto,
  saveLocalVisit,
  updateLocalObservation,
  updateVisitSyncState,
} from '../database/db';
import { SCHEMA_STATEMENTS } from '../database/schema';

const mockExecAsync = jest.fn().mockResolvedValue(undefined);
const mockRunAsync = jest.fn().mockResolvedValue({ changes: 1 });
const mockGetAllAsync = jest.fn().mockResolvedValue([]);

jest.mock('expo-sqlite', () => ({
  openDatabaseAsync: jest.fn().mockResolvedValue({
    execAsync: (...args: unknown[]) => mockExecAsync(...args),
    runAsync: (...args: unknown[]) => mockRunAsync(...args),
    getAllAsync: (...args: unknown[]) => mockGetAllAsync(...args),
  }),
}));

describe('Local SQLite DB (Phase 8A)', () => {
  beforeEach(() => {
    resetDbCacheForTests();
    mockExecAsync.mockClear();
    mockRunAsync.mockClear();
    mockGetAllAsync.mockReset().mockResolvedValue([]);
  });

  it('initializes all tables and indexes once', async () => {
    await getDatabase();
    await getDatabase();
    expect(mockExecAsync).toHaveBeenCalledTimes(SCHEMA_STATEMENTS.length);
  });

  it('saves local visit + observations, updates observation, and transitions sync state', async () => {
    await saveLocalVisit(
      {
        clientVisitId: 'cv-1',
        serverVisitId: null,
        buildingId: 'b-1',
        visitorId: 'u-1',
        planVersionId: 'pv-1',
        visitDate: '2026-11-28T00:00:00.000Z',
        status: 'DRAFT',
        progressStatus: 'IN_PROGRESS',
        remarks: null,
        syncState: 'LOCAL_DRAFT',
        syncError: null,
        retryCount: 0,
        updatedAt: '2026-11-28T00:00:00.000Z',
      },
      [
        {
          clientObsId: 'co-1',
          clientVisitId: 'cv-1',
          serverObsId: null,
          planItemId: 'pi-1',
          equipmentType: 'MODULE',
          make: 'Waaree',
          specification: null,
          capacity: 580,
          capacityUnit: 'Wp',
          plannedQuantity: 250,
          actualQuantity: null,
          remarks: null,
        },
      ],
    );

    expect(mockRunAsync).toHaveBeenCalledTimes(2);

    await updateLocalObservation('co-1', 120, 'Mounted half');
    await updateVisitSyncState('cv-1', 'PENDING_SYNC');
    await updateVisitSyncState('cv-1', 'FAILED', {
      syncError: 'Network timeout',
      incrementRetry: true,
    });
    await updateVisitSyncState('cv-1', 'SYNCED', {
      serverVisitId: 'sv-1',
      syncError: null,
    });

    expect(mockRunAsync).toHaveBeenCalledTimes(6);

    await saveLocalPhoto({
      clientPhotoId: 'cp-1',
      clientVisitId: 'cv-1',
      buildingId: 'b-1',
      localUri: 'file:///local/photo1.jpg',
      category: 'SOLAR_MODULES',
      latitude: 26.86,
      longitude: 80.91,
      accuracyMeters: 8,
      capturedAt: '2026-11-28T00:00:00.000Z',
      fileSize: 120000,
      mimeType: 'image/jpeg',
      width: 1600,
      height: 1200,
      syncState: 'PENDING_SYNC',
      syncError: null,
      retryCount: 0,
      serverPhotoId: null,
    });

    await getLocalVisits();
    await getLocalObservations('cv-1');
    await getLocalPhotosForVisit('cv-1');
    await getPendingVisitsForSync();
    expect(mockGetAllAsync).toHaveBeenCalledTimes(4);
  });
});
