import React, { useCallback, useEffect, useState } from 'react';
import { GoogleSignInButton } from './GoogleSignInButton';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:4000/api/v1';
const GOOGLE_CLIENT_ID = (import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined)?.trim() ?? '';

interface SiteItem {
  id: string;
  siteCode: string;
  institutionName: string;
  city: string;
  state: string;
  buildingCount: number;
}

interface BuildingItem {
  id: string;
  buildingCode: string;
  buildingName: string;
  status: string;
}

interface DashboardSummary {
  siteCount: number;
  buildingCount: number;
  submittedVisitCount: number;
  photoCount: number;
}

export function App() {
  const [token, setToken] = useState<string | null>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);

  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [sites, setSites] = useState<SiteItem[]>([]);
  const [selectedSiteId, setSelectedSiteId] = useState<string>('');
  const [buildings, setBuildings] = useState<BuildingItem[]>([]);
  const [selectedBuildingId, setSelectedBuildingId] = useState<string>('');
  const [downloading, setDownloading] = useState<string | null>(null);

  async function apiGet<T>(path: string, authToken: string): Promise<T> {
    const res = await fetch(`${API_URL}${path}`, {
      headers: { Authorization: `Bearer ${authToken}` },
    });
    const json = (await res.json()) as { success: boolean; data: T; error?: { message: string } };
    if (!res.ok || !json.success) {
      throw new Error(json.error?.message || 'Request failed');
    }
    return json.data;
  }

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const res = await fetch(`${API_URL}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const json = (await res.json()) as {
        success: boolean;
        data?: { accessToken: string };
        error?: { message: string };
      };
      if (!res.ok || !json.success || !json.data) {
        throw new Error(json.error?.message || 'Login failed');
      }
      setToken(json.data.accessToken);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed');
    }
  };

  const handleGoogleCredential = async (idToken: string) => {
    setError(null);
    try {
      const res = await fetch(`${API_URL}/auth/google`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      });
      const json = (await res.json()) as {
        success: boolean;
        data?: { accessToken: string };
        error?: { message: string };
      };
      if (!res.ok || !json.success || !json.data) {
        throw new Error(json.error?.message || 'Google sign-in failed');
      }
      setToken(json.data.accessToken);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google sign-in failed');
    }
  };

  const handleGoogleError = useCallback((message: string) => setError(message), []);

  useEffect(() => {
    if (!token) return;
    void (async () => {
      try {
        const [sum, siteRes] = await Promise.all([
          apiGet<DashboardSummary>('/dashboard/summary', token),
          apiGet<{ items: SiteItem[] }>('/sites?page=1&pageSize=100', token),
        ]);
        setSummary(sum);
        setSites(siteRes.items);
        if (siteRes.items[0]) {
          setSelectedSiteId(siteRes.items[0].id);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load data');
      }
    })();
  }, [token]);

  useEffect(() => {
    if (!token || !selectedSiteId) return;
    void (async () => {
      try {
        const bRes = await apiGet<{ items: BuildingItem[] }>(
          `/sites/${selectedSiteId}/buildings?page=1&pageSize=100`,
          token,
        );
        setBuildings(bRes.items);
        setSelectedBuildingId(bRes.items[0]?.id ?? '');
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load buildings');
      }
    })();
  }, [token, selectedSiteId]);

  const downloadFile = async (path: string, fallbackName: string) => {
    if (!token) return;
    setDownloading(path);
    setError(null);
    try {
      const res = await fetch(`${API_URL}${path}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        throw new Error(`Download failed (${res.status})`);
      }
      const blob = await res.blob();
      const disposition = res.headers.get('content-disposition') ?? '';
      const match = /filename="([^"]+)"/.exec(disposition);
      const filename = match?.[1] || fallbackName;

      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Download failed');
    } finally {
      setDownloading(null);
    }
  };

  return (
    <div
      style={{
        fontFamily: 'system-ui, sans-serif',
        background: '#F7F9FB',
        color: '#0B2545',
        minHeight: '100vh',
        padding: '24px',
      }}
    >
      <div style={{ maxWidth: 840, margin: '0 auto' }}>
        <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h1 style={{ margin: 0 }}>Solar Installation Reports Portal</h1>
          {token ? (
            <button onClick={() => setToken(null)} style={{ padding: '8px 16px' }}>
              Logout
            </button>
          ) : null}
        </header>

        {error ? (
          <div style={{ background: '#FDECEA', color: '#C0392B', padding: 12, marginTop: 16 }}>
            {error}
          </div>
        ) : null}

        {!token ? (
          <form
            onSubmit={handleLogin}
            style={{
              background: '#fff',
              padding: 24,
              borderRadius: 10,
              marginTop: 24,
              border: '1px solid #DCE3EC',
              maxWidth: 400,
            }}
          >
            <h2>Sign In</h2>
            <div style={{ marginBottom: 12 }}>
              <label>Email</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                style={{ width: '100%', padding: 10, marginTop: 4 }}
              />
            </div>
            <div style={{ marginBottom: 16 }}>
              <label>Password</label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                style={{ width: '100%', padding: 10, marginTop: 4 }}
              />
            </div>
            <button
              type="submit"
              style={{
                background: '#2E9E5B',
                color: '#fff',
                border: 'none',
                padding: '12px 20px',
                borderRadius: 8,
                cursor: 'pointer',
              }}
            >
              Sign In
            </button>
            {GOOGLE_CLIENT_ID ? (
              <div style={{ marginTop: 16 }}>
                <div style={{ textAlign: 'center', color: '#5B6B7F', marginBottom: 8 }}>or</div>
                <GoogleSignInButton
                  clientId={GOOGLE_CLIENT_ID}
                  onCredential={(idToken) => void handleGoogleCredential(idToken)}
                  onError={handleGoogleError}
                />
              </div>
            ) : null}
          </form>
        ) : (
          <div style={{ marginTop: 24, display: 'grid', gap: 16 }}>
            {summary ? (
              <div style={{ display: 'flex', gap: 12 }}>
                <div style={{ flex: 1, background: '#fff', padding: 16, borderRadius: 8 }}>
                  <strong>Sites:</strong> {summary.siteCount}
                </div>
                <div style={{ flex: 1, background: '#fff', padding: 16, borderRadius: 8 }}>
                  <strong>Buildings:</strong> {summary.buildingCount}
                </div>
                <div style={{ flex: 1, background: '#fff', padding: 16, borderRadius: 8 }}>
                  <strong>Submitted Visits:</strong> {summary.submittedVisitCount}
                </div>
                <div style={{ flex: 1, background: '#fff', padding: 16, borderRadius: 8 }}>
                  <strong>Photos:</strong> {summary.photoCount}
                </div>
              </div>
            ) : null}

            <div style={{ background: '#fff', padding: 20, borderRadius: 10 }}>
              <h2>Select Site & Building</h2>
              <div style={{ display: 'grid', gap: 12 }}>
                <div>
                  <label>Site: </label>
                  <select
                    value={selectedSiteId}
                    onChange={(e) => setSelectedSiteId(e.target.value)}
                    style={{ padding: 8, minWidth: 280 }}
                  >
                    {sites.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.siteCode} — {s.institutionName} ({s.city})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label>Building: </label>
                  <select
                    value={selectedBuildingId}
                    onChange={(e) => setSelectedBuildingId(e.target.value)}
                    style={{ padding: 8, minWidth: 280 }}
                  >
                    {buildings.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.buildingCode} — {b.buildingName} ({b.status})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div style={{ display: 'flex', gap: 12, marginTop: 20 }}>
                <button
                  disabled={!selectedSiteId || downloading !== null}
                  onClick={() =>
                    void downloadFile(`/reports/sites/${selectedSiteId}/excel`, 'site_report.xlsx')
                  }
                  style={{ padding: '10px 16px' }}
                >
                  Download Site Excel (.xlsx)
                </button>
                <button
                  disabled={!selectedBuildingId || downloading !== null}
                  onClick={() =>
                    void downloadFile(
                      `/reports/buildings/${selectedBuildingId}/excel`,
                      'building_report.xlsx',
                    )
                  }
                  style={{ padding: '10px 16px' }}
                >
                  Download Building Excel (.xlsx)
                </button>
                <button
                  disabled={!selectedBuildingId || downloading !== null}
                  onClick={() =>
                    void downloadFile(
                      `/reports/buildings/${selectedBuildingId}/photos`,
                      'building_photos.zip',
                    )
                  }
                  style={{
                    padding: '10px 16px',
                    background: '#2E9E5B',
                    color: '#fff',
                    border: 'none',
                    borderRadius: 6,
                  }}
                >
                  Download Building Photos (.zip)
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
