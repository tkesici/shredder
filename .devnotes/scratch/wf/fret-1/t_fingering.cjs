const { chromium } = require('playwright');
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
  await page.route('**/__t.html', (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><html><body></body></html>' }));
  await page.goto('http://localhost:5181/__t.html');
  const out = await page.evaluate(async () => {
    const F = await import('/src/theory/fingering.ts'); const C = await import('/src/theory/chords.ts');
    const names = ['', 'e', 'B', 'G', 'D', 'A', 'E'];
    const fmt = (fg) => fg.placements.map((p) => `${p.finger} ${names[p.string]}/${p.fret}` + (p.barreToString !== p.string ? ` barre→${names[p.barreToString]}` : '')).join(', ') || '(open)';
    const lines = [];
    for (const bank of ['open', 'power']) for (const ch of C.CHORD_BANKS[bank]) lines.push(`${ch.name.padEnd(10)} ${JSON.stringify(ch.frets).padEnd(22)} guitar: ${fmt(F.fingeringFor(ch.frets)).padEnd(46)} bass: ${fmt(F.bassFingeringFor(ch.frets))}`);
    lines.push('same object for equal shapes: ' + (F.fingeringFor([0, 0, 0, 2, 2, 0]) === F.fingeringFor(C.CHORD_BANKS.open[1].frets)));
    const general = { 'Bm x24432': [2, 3, 4, 4, 2, -1], 'F#m 244222': [2, 2, 2, 4, 4, 2], 'A7 x02020': [0, 2, 0, 2, 0, -1], 'Fmaj7 xx3210': [0, 1, 2, 3, -1, -1], 'E7 020100': [0, 0, 1, 0, 2, 0], 'Dsus4 xx0233': [3, 3, 2, 0, -1, -1], 'C7 x32310': [0, 1, 3, 2, 3, -1], 'G7 320001': [1, 0, 0, 0, 2, 3], 'A barre 577655': [5, 5, 6, 7, 7, 5], 'B x24442': [2, 4, 4, 4, 2, -1], 'wide 1x5x9x': [-1, 9, -1, 5, -1, 1], 'six notes': [1, 2, 3, 4, 5, 6], 'open': [0, 0, 0, 0, 0, 0], 'treble only': [1, 1, 0, -1, -1, -1], 'G alt 320033': [3, 3, 0, 0, 2, 3] };
    for (const [n, f] of Object.entries(general)) lines.push(`${n.padEnd(16)} ${JSON.stringify(f).padEnd(22)} guitar: ${fmt(F.fingeringFor(f)).padEnd(46)} bass: ${fmt(F.bassFingeringFor(f))}`);
    for (const m of [36, 38, 40, 41, 43, 45, 47]) lines.push(`bass note ${m}: ${fmt(F.bassNoteFingering(m))}`);
    return lines.join('\n');
  });
  console.log(out);
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
