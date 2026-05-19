const BASE = '';

async function request(path, options = {}) {
  const res = await fetch(`${BASE}${path}`, {
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', ...options.headers },
    ...options,
  });
  if (res.status === 401 && !path.includes('/auth/')) {
    const err = new Error('Login required');
    err.code = 'AUTH_REQUIRED';
    throw err;
  }
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: res.statusText }));
    throw new Error(err.error || 'Request failed');
  }
  if (res.headers.get('content-type')?.includes('text/html')) return res.text();
  return res.json();
}

export const api = {
  authStatus: () => request('/api/auth/status'),
  login: (password) => request('/api/auth/login', { method: 'POST', body: JSON.stringify({ password }) }),
  logout: () => request('/api/auth/logout', { method: 'POST' }),
  getSettings: () => request('/api/settings'),
  updateSettings: (body) => request('/api/settings', { method: 'PUT', body: JSON.stringify(body) }),
  getIntegrations: () => request('/api/integrations'),
  getSessions: (params = {}) => {
    const q = new URLSearchParams(params).toString();
    return request(`/api/sessions${q ? `?${q}` : ''}`);
  },
  createSession: (body) => request('/api/sessions', { method: 'POST', body: JSON.stringify(body) }),
  updateSession: (id, body) => request(`/api/sessions/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
  deleteSession: (id) => request(`/api/sessions/${id}`, { method: 'DELETE' }),
  getTimesheet: (params = {}) => {
    const q = new URLSearchParams(params).toString();
    return request(`/api/timesheet?${q}`);
  },
  reportUrl: (params = {}) => {
    const q = new URLSearchParams(params).toString();
    return `/api/report?${q}`;
  },
};
