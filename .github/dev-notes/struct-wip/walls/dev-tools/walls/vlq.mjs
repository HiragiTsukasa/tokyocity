// whole numbers as printable text: 5 bits a character, lowest first, 32 = more follows; signed numbers zigzag. The alphabet needs no escaping in JSON
export const ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
export class Col { constructor() { this.s = []; } u(v) { if (!(v >= 0) || v !== Math.floor(v)) throw new Error('not a whole number ' + v); do { const d = v % 32; v = Math.floor(v / 32); this.s.push(ABC[v ? d + 32 : d]); } while (v); return this; } i(v) { return this.u(v < 0 ? -v * 2 - 1 : v * 2); } toString() { return this.s.join(''); } }
/** checksum of the columns: FNV-1a, 32 bits, over the characters of all strings */
export function sumOf(list) { let h = 0x811c9dc5; for (const s of list) for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); } return h >>> 0; }
