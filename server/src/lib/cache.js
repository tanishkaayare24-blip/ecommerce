/**
 * Small in-process TTL cache (LRU-ish: oldest entry evicted when full).
 *
 * Good enough for a single API instance. With several instances you'd move this to
 * Redis so invalidations reach every process.
 */
class TtlCache {
  constructor({ maxEntries = 2000 } = {}) {
    this.maxEntries = maxEntries;
    this.store = new Map();
    this.inflight = new Map();
    this.stats = { hits: 0, misses: 0 };
  }

  get(key) {
    const entry = this.store.get(key);
    if (!entry) return undefined;
    if (entry.expiresAt <= Date.now()) {
      this.store.delete(key);
      return undefined;
    }
    return entry.value;
  }

  set(key, value, ttlMs) {
    if (this.store.size >= this.maxEntries) {
      this.store.delete(this.store.keys().next().value);
    }
    this.store.set(key, { value, expiresAt: Date.now() + ttlMs });
  }

  del(key) {
    this.store.delete(key);
  }

  delPrefix(prefix) {
    for (const key of this.store.keys()) if (key.startsWith(prefix)) this.store.delete(key);
  }

  clear() {
    this.store.clear();
    this.inflight.clear();
  }

  /**
   * Return the cached value or compute it once. Concurrent misses for the same key share
   * one computation (prevents a stampede when a hot key expires).
   */
  async wrap(key, ttlMs, compute) {
    const hit = this.get(key);
    if (hit !== undefined) {
      this.stats.hits += 1;
      return hit;
    }
    this.stats.misses += 1;
    if (this.inflight.has(key)) return this.inflight.get(key);
    const promise = Promise.resolve()
      .then(compute)
      .then((value) => {
        this.set(key, value, ttlMs);
        return value;
      })
      .finally(() => this.inflight.delete(key));
    this.inflight.set(key, promise);
    return promise;
  }
}

const cache = new TtlCache();

const CACHE_KEYS = {
  categories: 'categories:list',
  product: (id) => `product:detail:${id}`,
  productPrefix: 'product:detail:',
};

/** Call after anything that changes product data visible on the detail page or category counts. */
function invalidateProducts(ids) {
  if (!ids) cache.delPrefix(CACHE_KEYS.productPrefix);
  else for (const id of ids) cache.del(CACHE_KEYS.product(id));
  cache.del(CACHE_KEYS.categories);
}

module.exports = { cache, TtlCache, CACHE_KEYS, invalidateProducts };
