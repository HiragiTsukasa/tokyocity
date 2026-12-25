// about 110 z14 tiles with water all over Tokyo (lat, lon of a point in each)
const P = {
  ocha:[35.7003,139.7636], suidobashi:[35.7022,139.7530], iidabashi:[35.7020,139.7450], nihonbashi:[35.6841,139.7744], chidori:[35.6908,139.7473], sakurada:[35.6790,139.7515],
  hibiya:[35.6771,139.7588], ichigaya:[35.6915,139.7355], benkei:[35.6794,139.7341], azuma:[35.7107,139.7985], sakurabashi:[35.7170,139.8050], ryogoku:[35.6965,139.7900],
  eitai:[35.6762,139.7872], kachidoki:[35.6620,139.7760], nakameguro:[35.6440,139.6990], gotanda:[35.6260,139.7240], shinagawa:[35.6200,139.7440], shibuya:[35.6560,139.7040],
  furukawa:[35.6440,139.7300], azabu:[35.6545,139.7370], shinobazu:[35.7120,139.7710], odaiba:[35.6300,139.7750], ariake:[35.6330,139.7900], toyosu:[35.6540,139.7960],
  shinonome:[35.6470,139.8080], tatsumi:[35.6440,139.8150], shinkiba:[35.6400,139.8300], kasai:[35.6420,139.8600], kasairinkai:[35.6380,139.8630], onagi_w:[35.6830,139.8000],
  onagi_e:[35.6840,139.8300], kinshi:[35.6960,139.8150], yokojikken:[35.6930,139.8210], kitajikken:[35.7060,139.8270], nakagawa_kyu:[35.7000,139.8440], arakawa_hirai:[35.7050,139.8500],
  arakawa_yotsugi:[35.7330,139.8300], arakawa_senju:[35.7560,139.8080], arakawa_nishiarai:[35.7700,139.7800], arakawa_kawaguchi:[35.7880,139.7250], arakawa_ukima:[35.7930,139.6920], arakawa_kasai:[35.6640,139.8480],
  nakagawa:[35.7450,139.8620], shinnaka:[35.7100,139.8850], ayase:[35.7600,139.8250], edogawa_shibamata:[35.7590,139.8800], edogawa_koiwa:[35.7300,139.8950], kyuedogawa:[35.6800,139.8950],
  sumida_senju:[35.7400,139.8000], sumida_oji:[35.7600,139.7500], sumida_shinden:[35.7760,139.7360], shakujii_oji:[35.7530,139.7360], shakujii_itabashi:[35.7510,139.7150], shakujii_koen:[35.7380,139.5970],
  shakujii_nerima:[35.7440,139.6400], kanda_takada:[35.7130,139.7060], kanda_edogawabashi:[35.7090,139.7300], kanda_nakano:[35.6920,139.6750], kanda_eifuku:[35.6780,139.6430], myosho:[35.7110,139.6760],
  myosho_ogi:[35.7160,139.6370], zenpuku:[35.6890,139.6300], zenpuku_ogi:[35.7000,139.6150], inokashira:[35.7000,139.5730], senzoku:[35.6010,139.6910], nomikawa:[35.5700,139.7200],
  haneda:[35.5500,139.7550], ebitori:[35.5530,139.7460], tama_rokugo:[35.5530,139.7060], tama_maruko:[35.5860,139.6680], tama_futako:[35.6110,139.6260], tama_noborito:[35.6320,139.5700],
  tama_koremasa:[35.6570,139.4930], tama_sekido:[35.6550,139.4470], tama_tachikawa:[35.6800,139.4100], tama_haijima:[35.7100,139.3500], tama_hamura:[35.7560,139.3100], tama_ome:[35.7850,139.2580],
  tama_mitake:[35.8010,139.1840], tama_shiromaru:[35.8110,139.1130], okutama:[35.8094,139.0966], okutamako:[35.7850,139.0350], okutamako_w:[35.7760,138.9950], nippara:[35.8500,139.0550],
  akigawa:[35.7270,139.2200], akigawa_itsuka:[35.7230,139.2300], hinohara:[35.7270,139.1480], asakawa:[35.6600,139.3500], asakawa_hino:[35.6650,139.4000], tamako:[35.7650,139.4430],
  sayamako:[35.7760,139.4150], nogawa:[35.6600,139.5500], nogawa_seijo:[35.6250,139.6150], kitazawa:[35.6500,139.6600], meguro_ikejiri:[35.6500,139.6850], meguro_kawa:[35.6340,139.7070],
  tachiai:[35.5980,139.7400], heiwajima:[35.5820,139.7450], keihin:[35.6050,139.7480], tennozu:[35.6230,139.7500], shiodome:[35.6590,139.7640], hama:[35.6600,139.7640],
  tsukuda:[35.6680,139.7850], etchujima:[35.6680,139.7930], ojima:[35.6890,139.8360], sunamachi:[35.6700,139.8390], mizumoto:[35.7870,139.8690], shinozaki:[35.7100,139.9050],
  machida_onda:[35.5500,139.4500], sakai:[35.5450,139.4450], tsurumi:[35.5950,139.4600], kurome:[35.7560,139.5300], ochiai:[35.7230,139.6900], shinkashi:[35.7900,139.6500],
  yoyogi:[35.6740,139.6990], takao:[35.6300,139.2600], nariki:[35.8200,139.2700], hinode:[35.7420,139.2570], tamacenter:[35.6250,139.4240], kitaaki:[35.7500,139.1000],
  nippara_up:[35.8600,139.0200], edogawa_kasai:[35.6560,139.8990], haneda_d:[35.5350,139.7900], wakasu:[35.6200,139.8350], aomi:[35.6180,139.7800], jonanjima:[35.5770,139.7850],
  shirogane:[35.6380,139.7200], gyoen:[35.6850,139.7100], koganei:[35.7170,139.5200], kodaira:[35.7270,139.4700], sengawa:[35.6600,139.5850],
};
const N = 16384, D2R = Math.PI / 180;
const tileOf = (lat, lon) => { const r = lat * D2R; return [Math.floor((lon + 180) / 360 * N), Math.floor((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * N)]; };
const list = []; const seen = new Set();
for (const k in P) { const t = tileOf(P[k][0], P[k][1]), key = t.join('/'); if (seen.has(key)) continue; seen.add(key); list.push({ name: k, tx: t[0], ty: t[1], lat: P[k][0], lon: P[k][1] }); }
module.exports = { P, list, tileOf };
if (require.main === module) { const T = require('/tmp/claude-0/s/543019230490/scratchpad/ts/tools/tiles.js'); let ok = 0; for (const t of list) { const b = T.get(t.tx, t.ty); if (b) ok++; else console.log('empty', t.name, t.tx, t.ty); } console.log(list.length, 'tiles,', ok, 'with data'); }
