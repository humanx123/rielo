// The free daily quota lives in this browser. Paid reels live in the Worker (shop.js); `packs` here is only a copy to show.
import { fresh } from './plans.js';

const KEY = 'rielo.account';
export function load() {
  let s = {};
  try { s = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { /* start clean */ }
  return fresh({ ...s, plan: 'gratis', founder: undefined }); // plans are not on sale: drop the ones bought in the old simulation
}
export const save = (s) => { localStorage.setItem(KEY, JSON.stringify(s)); return s; };
