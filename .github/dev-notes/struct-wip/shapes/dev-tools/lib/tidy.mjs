// names as a plate or a sign shows them: without translation, reading, floor, platform or lane
const BR = '[(（]', EB = '[)）]?\\s*$', LATIN = new RegExp('\\s*' + BR + "[\\u0020-\\u0027\\u002A-\\u024F\\u1E00-\\u1EFF\\u2018\\u2019]+" + EB), KANA = new RegExp('(?<=[\\u4e00-\\u9fff0-9])\\s*' + BR + '[ぁ-ゖー・\\s]+' + EB), LANE = new RegExp('\\s*' + BR + '第?\\d通行帯' + EB);
const half = s => s.replace(/[Ａ-Ｚａ-ｚ０-９]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xFEE0));
const strip = s => half(String(s || '').normalize('NFC')).replace(LATIN, '').replace(KANA, '').replace(LANE, '').trim();
// not built yet, or no name at all ("private bridge", "bridge without a name", "temporary footbridge")
export const nameless = s => /仮称/.test(s || '') || /^(個人橋|無名橋|仮設|仮橋|橋$)/.test(s || '');
/** first of several names, tidy; '' = none */
export const clean = s => { const n = strip(String(s || '').replace(/\s*[;；].*$/, '')); return nameless(s) ? '' : n; };
/** name of a deck: the line on a viaduct, the bridge on a street, the footbridge or the building of a passage; null = none */
export function deckName(n, cls) { if (!n || nameless(n)) return null; const P = String(n).split(/\s*[;；]\s*|,\s+/).map(strip).filter(Boolean);
  if (cls === 'foot') { const ok = P.filter(s => !/番線|\d階|改札|方面|トイレ|エレベーター|エスカレーター|^\(|^（/.test(s)); return ok.find(s => /(橋|デッキ|ブリッジ|歩道|通路|ウォーク|プロムナード|Bridge)/.test(s)) || ok.find(s => /駅$/.test(s)) || ok[0] || null; }
  if (cls === 'road') return P.find(s => /(橋|高架|陸橋)([(（].*)?$/.test(s)) || P[0] || null; return P.find(s => !/^(留置|ETC|側線|引上|引込)|番線|駅$/.test(s)) || null; }
/** name of a stair: a slope with a name, a footbridge, a station with the number of its entrance; null = none */
export function stairName(n) { if (!n || nameless(n)) return null; const P = String(n).split(/\s*[;；]\s*/).map(s => strip(s).replace(/[(（]改札(外|内)[)）]/, '').trim()).filter(Boolean), gate = P.slice(1).find(s => /(出入口|出口|[東西南北]口)$/.test(s) && !/^出入口$/.test(s)), b = P[0] || '';
  if (/^(屋外)?[東西南北]?階段|^[A-Z]階段$|階段・|Floor|Basement|footway|Stairs|階⇔|用階段$/i.test(b)) return gate || null; return gate ? b + ' ' + gate : b || null; }
