import api from './client';

const data = (r) => r.data.data;
const withMeta = (r) => ({ items: r.data.data, meta: r.data.meta });
const clean = (params) => Object.fromEntries(Object.entries(params || {}).filter(([, v]) => v !== '' && v != null));

export const adminApi = {
  overview: () => api.get('/admin/stats/overview').then(data),
  sales: (days = 30) => api.get('/admin/stats/sales', { params: { days } }).then(data),
  lowStock: () => api.get('/admin/stats/low-stock').then(data),

  products: (params) => api.get('/admin/products', { params: clean(params) }).then(withMeta),
  product: (id) => api.get(`/admin/products/${id}`).then(data),
  createProduct: (body) => api.post('/admin/products', body).then(data),
  updateProduct: (id, body) => api.put(`/admin/products/${id}`, body).then(data),
  adjustStock: (id, body) => api.patch(`/admin/products/${id}/stock`, body).then(data),
  deactivateProduct: (id) => api.delete(`/admin/products/${id}`).then(data),
  importProducts: (file) => {
    const form = new FormData();
    form.append('file', file);
    return api.post('/admin/products/import', form).then(data);
  },

  orders: (params) => api.get('/admin/orders', { params: clean(params) }).then(withMeta),
  order: (id) => api.get(`/admin/orders/${id}`).then(data),
  updateOrderStatus: (id, status, note) => api.patch(`/admin/orders/${id}/status`, { status, note: note || undefined }).then(data),
  bulkOrderStatus: (orderIds, status, note) => api.post('/admin/orders/bulk-status', { orderIds, status, note: note || undefined }).then(data),

  users: (params) => api.get('/admin/users', { params: clean(params) }).then(withMeta),
  changeRole: (id, role) => api.patch(`/admin/users/${id}/role`, { role }).then(data),

  auditLogs: (params) => api.get('/admin/audit-logs', { params: clean(params) }).then(withMeta),
};

/** Allowed next statuses; mirrors the server state machine (server is the source of truth). */
export const NEXT_STATUSES = {
  PENDING: ['CONFIRMED', 'CANCELLED'],
  CONFIRMED: ['SHIPPED', 'CANCELLED'],
  SHIPPED: ['DELIVERED'],
  DELIVERED: [],
  CANCELLED: [],
};
