import { DurableObject } from 'cloudflare:workers';

// One object per buyer code: the balance can't be raced, and each payment counts once however many times it is reported.
const TRIES = 3; // AI scripts included with each paid reel
const view = (s) => ({ packs: s.packs, scripts: s.scripts });

export class Account extends DurableObject {
  async read() { return (await this.ctx.storage.get('s')) || { packs: 0, scripts: 0, grants: {}, spent: [] }; }
  async write(s) { await this.ctx.storage.put('s', s); return view(s); }

  async balance() { return view(await this.read()); }

  async grant(id, reels) {
    const s = await this.read();
    if (s.grants[id]) return view(s);
    s.grants[id] = reels; s.packs += reels; s.scripts += reels * TRIES;
    return this.write(s);
  }

  /** Refund or dispute. Also blocks a grant that has not arrived yet. */
  async revoke(id, reels) {
    const s = await this.read(), had = s.grants[id];
    if (had === 'devuelto') return view(s);
    s.grants[id] = 'devuelto';
    if (had) { s.packs = Math.max(0, s.packs - reels); s.scripts = Math.max(0, s.scripts - reels * TRIES); }
    return this.write(s);
  }

  /** One download. The same id twice (a retry after a lost answer) is charged once. */
  async spend(id) {
    const s = await this.read();
    if (s.spent.includes(id)) return view(s);
    if (s.packs < 1) return null;
    s.packs--; s.spent = [...s.spent.slice(-49), id];
    return this.write(s);
  }

  /** Reserves one AI script; giveBack() returns it when the AI fails. */
  async takeScript() {
    const s = await this.read();
    if (s.packs < 1 || s.scripts < 1) return false;
    s.scripts--; await this.write(s);
    return true;
  }
  async giveBack() { const s = await this.read(); s.scripts++; await this.write(s); }
}
