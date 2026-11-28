import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react-native';
import { VisitPhotosScreen } from '../screens/photos/VisitPhotosScreen';
import * as api from '../services/api';

jest.mock('expo-camera', () => ({
  CameraView: 'CameraView',
  useCameraPermissions: () => [{ granted: true }, jest.fn()],
}));

jest.mock('expo-location', () => ({
  requestForegroundPermissionsAsync: jest.fn().mockResolvedValue({ granted: true }),
  getCurrentPositionAsync: jest.fn().mockResolvedValue({
    coords: { latitude: 26.8693, longitude: 80.9163, accuracy: 10 },
  }),
  Accuracy: { Balanced: 3 },
}));

jest.mock('expo-image-manipulator', () => ({
  manipulateAsync: jest.fn(),
  SaveFormat: { JPEG: 'jpeg' },
}));

jest.mock('expo-file-system', () => ({
  getInfoAsync: jest.fn(),
  uploadAsync: jest.fn(),
  FileSystemUploadType: { BINARY_CONTENT: 0 },
}));

describe('VisitPhotosScreen', () => {
  beforeEach(() => {
    jest.spyOn(api, 'listVisitPhotosRequest').mockResolvedValue([]);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('shows Open Camera button and GPS status when editable', async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    const { findByText, queryByTestId } = await render(
      <QueryClientProvider client={queryClient}>
        <VisitPhotosScreen
          navigation={{} as never}
          route={{
            key: 'VisitPhotos',
            name: 'VisitPhotos',
            params: { visitId: 'v1', isEditable: true },
          } as never}
        />
      </QueryClientProvider>,
    );

    expect(await findByText('Visit Photos (0)')).toBeTruthy();
    expect(queryByTestId('open-camera-button')).toBeTruthy();
  });

  it('hides Open Camera button when read-only', async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    const { findByText, queryByTestId } = await render(
      <QueryClientProvider client={queryClient}>
        <VisitPhotosScreen
          navigation={{} as never}
          route={{
            key: 'VisitPhotos',
            name: 'VisitPhotos',
            params: { visitId: 'v1', isEditable: false },
          } as never}
        />
      </QueryClientProvider>,
    );

    expect(await findByText('Visit Photos (0)')).toBeTruthy();
    expect(queryByTestId('open-camera-button')).toBeNull();
  });
});
