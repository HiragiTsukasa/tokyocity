const { start } = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js');
(async () => { const H = await start({ mobile: true }), pg = H.page; await H.boot('autostart=1&nosave=1&q=low&plateau=0&lat=35.6812&lon=139.7671', 240000);
  await pg.evaluate(() => { document.getElementById('btn-menu').click(); }); await pg.waitForTimeout(500);
  await pg.evaluate(() => { document.querySelector('#menu .tab[data-tab="credits"]').click(); const p = [...document.querySelectorAll('.tabpane[data-pane="credits"] li')].find((l) => l.textContent.includes('three.js')); p.scrollIntoView({ block: 'start' }); }); await pg.waitForTimeout(500);
  const r = await pg.evaluate(async () => { const a = [...document.querySelectorAll('.tabpane[data-pane="credits"] a')].filter((x) => x.getAttribute('href').startsWith('lib/')); const o = []; for (const x of a) { const f = await fetch(x.href); o.push([x.getAttribute('href'), f.status, (await f.text()).slice(0, 40)]); } return o; });
  console.log(JSON.stringify(r)); await H.shot('/tmp/claude-0/s/543019230490/scratchpad/fl/shots/credits.png'); console.log('errors', JSON.stringify(H.errs())); await H.close(); process.exit(0); })();
