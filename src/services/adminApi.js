const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');

async function request(path, options = {}) {
  const response = await fetch(`${API_BASE}${path}`, {
    credentials: 'include',
    ...options,
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const err = new Error(data.error || `Request failed (${response.status})`);
    err.status = response.status;
    err.data = data;
    throw err;
  }
  return data;
}

export function getAdminSession() {
  return request('/api/admin/me');
}

export function adminLogin(email, password) {
  return request('/api/admin/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
}

export function adminLogout() {
  return request('/api/admin/logout', { method: 'POST' });
}

export function listAdminDocuments() {
  return request('/api/admin/documents');
}

export function uploadAdminDocument({ file, title, isLatestResume }) {
  const form = new FormData();
  form.append('file', file);
  if (title?.trim()) form.append('title', title.trim());
  form.append('isLatestResume', String(Boolean(isLatestResume)));
  return request('/api/admin/documents', {
    method: 'POST',
    body: form,
  });
}

export function replaceAdminDocument(id, { file, title }) {
  const form = new FormData();
  form.append('file', file);
  if (title?.trim()) form.append('title', title.trim());
  return request(`/api/admin/documents/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: form,
  });
}

export function reprocessAdminDocument(id) {
  return request(`/api/admin/documents/${encodeURIComponent(id)}/reprocess`, {
    method: 'POST',
  });
}

export function deleteAdminDocument(id) {
  return request(`/api/admin/documents/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}
