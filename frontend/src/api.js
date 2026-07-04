const API = '/api';

async function request(path, options = {}) {
  const token = localStorage.getItem('token');
  const headers = { 'Content-Type': 'application/json', ...options.headers };
  if (token) headers['Authorization'] = `Bearer ${token}`;

  const res = await fetch(`${API}${path}`, { ...options, headers });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Request failed');
  return data;
}

export const auth = {
  register: (body) => request('/auth/register', { method: 'POST', body: JSON.stringify(body) }),
  login: (body) => request('/auth/login', { method: 'POST', body: JSON.stringify(body) }),
  me: () => request('/auth/me'),
};

export const services = {
  list: () => request('/services'),
  create: (body) => request('/services', { method: 'POST', body: JSON.stringify(body) }),
  accept: (id) => request(`/services/${id}/accept`, { method: 'POST' }),
  updateStatus: (id, status) => request(`/services/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }),
};

export const ratings = {
  create: (body) => request('/ratings', { method: 'POST', body: JSON.stringify(body) }),
  getUser: (userId) => request(`/ratings/user/${userId}`),
};
