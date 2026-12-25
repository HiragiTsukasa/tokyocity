// What does measuring and painting shop names cost, on the main thread and in a worker? usage: node meas.js
const { chromium } = require('playwright'), http = require('http');
const names = ['三菱東京UFJ銀行','セブン-イレブン','ファミリーマート','ローソン','松屋','吉野家','すき家','ドトールコーヒーショップ','スターバックス','丸亀製麺','日本橋髙島屋','大戸屋ごはん処','鳥貴族','串カツ田中','魚民','白木屋','笑笑','和民','磯丸水産','塚田農場','餃子の王将','天下一品','一蘭','一風堂','博多天神','日高屋','富士そば','ゆで太郎','小諸そば','てもみん','ほけんの窓口','マツモトキヨシ','ウエルシア薬局','ココカラファイン','サンドラッグ','トモズ','東京都民銀行','みずほ銀行','三井住友銀行','りそな銀行','郵便局','観光案内所','診療所','歯科医院','眼科クリニック','整骨院','美容室','理髪店','花屋','書店','文房具','写真館','宝石店','時計店','眼鏡市場','靴流通センター'];
(async () => {
  const s = http.createServer((q, r) => { r.writeHead(200, { 'content-type': q.url.endsWith('.js') ? 'text/javascript' : 'text/html' }); r.end(q.url.endsWith('.js') ? `onmessage=(e)=>{const g=new OffscreenCanvas(1,1).getContext('2d');const out=[];for(let k=0;k<2;k++){const t=performance.now();g.font=e.data.f;const w=e.data.n.map((n)=>g.measureText(n).width);out.push(performance.now()-t,w.reduce((a,b)=>a+b,0));}postMessage(out)}` : '<!doctype html><body>x'); }).listen(0);
  const br = await chromium.launch(), pg = await br.newPage(); await pg.goto('http://127.0.0.1:' + s.address().port + '/');
  const fs = require('fs'), F = /const FONT = (.*?);\n/s.exec(fs.readFileSync('/tmp/claude-0/s/543019230490/scratchpad/wt/cell-worker/js/props.js', 'utf8'))[1]; console.log(F);
  const font = 'bold 38px ' + eval(F);
  console.log(JSON.stringify(await pg.evaluate(async ([n, font]) => {
    const out = {}, g = document.createElement('canvas').getContext('2d'), T = (k, f) => { const t = performance.now(), v = f(); out[k] = [+(performance.now() - t).toFixed(1), v]; }, sum = () => n.map((x) => g.measureText(x).width).reduce((a, b) => a + b, 0);
    const w = new Worker('/w.js'); out.worker = await new Promise((r) => { w.onmessage = (e) => r(e.data); w.postMessage({ f: font, n }); });
    T('set', () => { g.font = font; }); T('first', sum); T('second', sum); g.font = font.replace('38', '30'); T('30 px', sum); g.font = font.replace('38', '30'); T('30 px again', sum); g.font = font; T('38 again', sum);
    T('chars', () => { const s = new Set(n.join('')); let w = 0; for (const c of s) w += g.measureText(c).width; return [s.size, w]; });
    T('chars again', () => { const s = new Set(n.join('')); let w = 0; for (const c of s) w += g.measureText(c).width; return [s.size, w]; });
    T('switching px', () => { let q = 0; for (const x of n) { g.font = font; q += g.measureText(x + '1').width; g.font = font.replace('38', '25'); q += g.measureText(x + '1').width; } return q; });
    const c = document.createElement('canvas'); c.width = 512; c.height = 1024; const h = c.getContext('2d'); h.font = font; T('paint', () => { n.forEach((x, i) => h.fillText(x, 10, i * 18)); return 0; }); T('paint again', () => { n.forEach((x, i) => h.fillText(x, 10, i * 18)); return 0; });
    return out;
  }, [names, font])));
  await br.close(); s.close();
})();
