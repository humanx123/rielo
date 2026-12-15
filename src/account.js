// Simulated account: everything lives in this browser's localStorage. In production the Worker keeps it (worker/index.js).
import { fresh } from './plans.js';

const KEY = 'rielo.account';
export const load = () => { try { return fresh(JSON.parse(localStorage.getItem(KEY) || '{}')); } catch { return fresh({}); } };
export const save = (s) => { localStorage.setItem(KEY, JSON.stringify(s)); return s; };
export const reset = () => localStorage.removeItem(KEY);

// The founder offer counts down on the landing. Simulated: starts at 200 and drops with each simulated purchase here.
const FKEY = 'rielo.founders';
export const foundersSold = () => Number(localStorage.getItem(FKEY) || 37);
export const sellFounder = () => localStorage.setItem(FKEY, String(foundersSold() + 1));
