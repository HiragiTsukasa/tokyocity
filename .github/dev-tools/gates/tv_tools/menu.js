// the menu on the iPhone: end of the 出典 pane, the help pane from top to bottom, the attribution line; is the last line of each pane readable (not below the attribution line)?
const { start } = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js');
(async () => { const H = await start({ mobile: true }), pg = H.page; await H.boot('autostart=1&nosave=1&q=low&plateau=0&lat=35.6812&lon=139.7671', 240000);
  const OUT = '/tmp/claude-0/s/543019230490/scratchpad/tv/out/';
  await pg.evaluate(() => { document.getElementById('btn-menu').click(); }); await pg.waitForTimeout(500);
  const tabs = await pg.evaluate(() => [...document.querySelectorAll('#menu .tab')].map((t) => t.dataset.tab + ':' + t.textContent.trim())); console.log('tabs', tabs.join(' '));
  for (const t of tabs.map((x) => x.split(':')[0])) {
    await pg.evaluate((t) => document.querySelector(`#menu .tab[data-tab="${t}"]`).click(), t); await pg.waitForTimeout(250);
    const r = await pg.evaluate((t) => { const p = document.querySelector(`.tabpane[data-pane="${t}"]`); let s = p; while (s && !(s.scrollHeight > s.clientHeight + 2 && /auto|scroll/.test(getComputedStyle(s).overflowY))) s = s.parentElement; if (s) s.scrollTop = 1e6;
      const kids = [...p.querySelectorAll('*')].filter((e) => e.children.length === 0 && e.textContent.trim() && e.getClientRects().length), last = kids.reduce((a, b) => (b.getBoundingClientRect().bottom > a.getBoundingClientRect().bottom ? b : a));
      const b = last.getBoundingClientRect(), line = [...document.querySelectorAll('*')].find((e) => e.children.length <= 6 && /OpenStreetMap contributors/.test(e.textContent) && !p.contains(e) && getComputedStyle(e).position !== 'static' && e.getBoundingClientRect().height < 80), l = line && line.getBoundingClientRect();
      const mid = document.elementFromPoint(b.left + 5, b.bottom - 5); return { last: last.textContent.trim().slice(-24), bottom: Math.round(b.bottom), attributionTop: l && Math.round(l.top), h: innerHeight, onTop: mid === last || last.contains(mid) || (mid && mid.contains(last)), text: p.innerText.length }; }, t);
    console.log(t, JSON.stringify(r)); await H.shot(OUT + 'menu_' + t + '.png');
    if (t === 'help' || /help|操作/.test(t)) { await pg.evaluate((t) => { const p = document.querySelector(`.tabpane[data-pane="${t}"]`); p.scrollIntoView({ block: 'start' }); }, t); await H.shot(OUT + 'menu_' + t + '_top.png'); console.log(await pg.evaluate((t) => document.querySelector(`.tabpane[data-pane="${t}"]`).innerText, t)); }
  }
  console.log('attribution:', await pg.evaluate(() => { const e = [...document.querySelectorAll('body *')].filter((e) => /OpenStreetMap contributors/.test(e.textContent)).pop(); return e.textContent.trim(); }));
  console.log('errors', JSON.stringify(H.errs())); await H.close(); process.exit(0); })();
