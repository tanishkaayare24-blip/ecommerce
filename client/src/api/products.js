import api from './client';

const withMeta = (r) => ({ items: r.data.data, meta: r.data.meta });

export const productsApi = {
  list: (params) => api.get('/products', { params }).then(withMeta),
  get: (id) => api.get(`/products/${id}`).then((r) => r.data.data),
  categories: () => api.get('/categories').then((r) => r.data.data),
};
