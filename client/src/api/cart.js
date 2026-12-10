import api from './client';

const data = (r) => r.data.data;

export const cartApi = {
  get: () => api.get('/cart').then(data),
  add: (productId, quantity) => api.post('/cart/items', { productId, quantity }).then(data),
  update: (productId, quantity) => api.patch(`/cart/items/${productId}`, { quantity }).then(data),
  remove: (productId) => api.delete(`/cart/items/${productId}`).then(data),
  clear: () => api.delete('/cart').then(data),
  merge: (items) => api.post('/cart/merge', { items }).then(data),
  quote: (items) => api.post('/cart/quote', { items }).then(data),
};
