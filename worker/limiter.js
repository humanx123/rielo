import { DurableObject } from 'cloudflare:workers';

// Daily counters that can't be raced (KV can: it is eventually consistent). One object for the whole service.
export class Limiter extends DurableObject {
  /** limits: [[name, max], …]. Takes one from each, or none and returns the name that is full. */
  async take(day, limits) {
    const s = this.ctx.storage;
    if ((await s.get('day')) !== day) { await s.deleteAll(); await s.put('day', day); }
    const used = await s.get(limits.map(([n]) => n));
    const full = limits.find(([n, max]) => (used.get(n) || 0) >= max);
    if (full) return full[0];
    await s.put(Object.fromEntries(limits.map(([n]) => [n, (used.get(n) || 0) + 1])));
    return null;
  }

  async count(day, name) { await this.take(day, [[name, Infinity]]); }

  /** Today's counters, without the per-IP ones. */
  async usage(day) {
    const all = await this.ctx.storage.list();
    return all.get('day') === day ? Object.fromEntries([...all].filter(([k]) => k === 'demo' || k === 'agotado' || k.startsWith('modelo:'))) : {};
  }
}
