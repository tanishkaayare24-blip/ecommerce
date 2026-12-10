import api from './client';

const data = (r) => r.data.data;
const withMeta = (r) => ({ items: r.data.data, meta: r.data.meta });

export const ordersApi = {
  checkout: (shipping) => api.post('/orders/checkout', { shipping }).then(data),
  pay: (id, card) => api.post(`/orders/${id}/pay`, card).then(data),
  cancel: (id) => api.post(`/orders/${id}/cancel`).then(data),
  listMine: (params) => api.get('/orders', { params }).then(withMeta),
  getMine: (id) => api.get(`/orders/${id}`).then(data),
};
