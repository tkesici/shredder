// Plumbing in the real game loop with real keys: free play, plucks, bank toggle, rock jump, rhythm mode, the bassist; then switches mid-change.
// usage: node runP.cjs PORT
const L = require('/tmp/claude-0/s/767637191183/scratchpad/tools/lib.cjs');
const R = '/tmp/claude-0/s/767637191183/scratchpad/wf/fret-1-review';
(async () => {
  const port = +process.argv[2];
  const { browser, page, errors } = await L.open(port);
  await L.enterStage(page, { char: 'alex', guitar: 'strat', cam: 2, settleMs: 1500 });
  await page.evaluate(async () => { const F = await import('/src/theory/fingering.ts'); const H = await import('/src/game/FrettingHand.ts'); const C = await import('/src/theory/chords.ts'); window.T = { F, H, C }; });
  let pass = 0, fail = 0; const check = (name, ok, extra) => { if (ok) pass++; else fail++; console.log((ok ? 'ok   ' : 'FAIL ') + name + (extra ? '  ' + extra : '')); };
  const st = () => page.evaluate(() => {
    const sh = window.__shredder, s = sh.stageScene, c = sh.controller, g = s.guitarist, p = s.povViewmodel; const SN = ['e', 'B', 'G', 'D', 'A', 'E'];
    const lab = (f) => !f ? 'null' : f.placements.length === 0 ? 'OPEN' : f.placements.map((q) => `${q.finger}:${SN[q.string - 1]}/${q.fret}${q.barreToString !== q.string ? '..' + SN[q.barreToString - 1] : ''}`).join(' ');
    return { lead: g.heldShape ? g.heldShape.join(',') : null, leadF: lab(g.holdState.fingering), leadIsOn: g.heldShape ? g.holdState.fingering === window.T.H.fingeringOn(g.guitarSpec, g.heldShape) : null, pov: p.heldShape ? p.heldShape.join(',') : null, povIsOn: p.heldShape ? p.fingering === window.T.H.fingeringOn(p.guitarSpec, p.heldShape) : null,
      active: c.activeChord.name, activeFrets: c.activeChord.frets.join(','), bass: lab(s.bassHoldState.fingering), jumpV: g.jumpVelocity, jumpH: g.jumpHeight, mode: c.mode, playing: c.rhythmPlaying, hits: c.hitsCount, misses: c.missesCount, strum: g.strumEnergy, povStrum: p.strumEnergy };
  });
  const key = async (code, wait = 350) => { await page.keyboard.press(code); await page.waitForTimeout(wait); return st(); };
  const frets = (bank, name) => page.evaluate(({ bank, name }) => window.T.C.CHORD_BANKS[bank].find((c) => c.name === name).frets.join(','), { bank, name });

  let s = await st(); check('before any chord: nothing held, fingering null', s.lead === null && s.leadF === 'null' && s.pov === null);
  s = await key('Digit3'); check('first action a single-string pluck: hand takes the default chord (Em) shape', s.lead === await frets('open', 'Em') && s.leadIsOn && s.pov === s.lead && s.povIsOn, `${s.lead} ${s.leadF}`);
  s = await key('KeyL'); check('free play L = F: lead and first person hold F', s.lead === '1,1,2,3,3,1' && s.leadIsOn && s.pov === s.lead && s.povIsOn, s.leadF);
  s = await key('Digit5'); check('pluck keeps the active chord shape (F)', s.lead === '1,1,2,3,3,1' && s.strum > 0);
  s = await key('Space'); check('Space strums the active chord again', s.lead === '1,1,2,3,3,1');
  const b0 = s.bass;
  s = await key('Enter', 250); check('Enter: rock jump with the active chord, first person strums too', (s.jumpV !== 0 || s.jumpH > 0) && s.lead === '1,1,2,3,3,1' && s.povStrum > 0, `jumpV ${s.jumpV.toFixed(2)} povStrum ${s.povStrum.toFixed(2)}`);
  await page.waitForTimeout(1500);
  await page.evaluate(() => window.__shredder.controller.toggleChordBank()); s = await key('KeyU'); check('power bank U = F5', s.lead === '-1,-1,-1,3,3,1' && s.leadIsOn, s.leadF);
  await page.evaluate(() => window.__shredder.controller.toggleChordBank());
  // the free-play groove: the bassist frets the root of the last chord
  await key('KeyJ', 1800); s = await st(); check('free play: bassist frets the chord root (G -> E/3)', s.bass === '1:E/3', `bass ${s.bass} (before ${b0})`);
  await key('KeyK', 1800); s = await st(); check('free play: bassist follows to C (A/3)', s.bass === '1:A/3', `bass ${s.bass}`);
  // bass guitar for the lead: same shape, fingered for the bass
  s = await key('PageUp', 900); check('PageUp from strat = bass: held C re-fingered for the bass', s.leadIsOn && s.povIsOn && s.leadF === '2:D/2 3:A/3', s.leadF);
  s = await key('PageDown', 900); check('back on the strat: C fingered for six strings', s.leadIsOn && s.leadF === '1:B/1 2:D/2 3:A/3', s.leadF);

  // rhythm mode
  await page.evaluate(() => { const c = window.__shredder.controller; c.setMode('rhythm'); });
  s = await key('KeyK'); check('rhythm mode, no song: lane keys play the first four chords (K = lane 2 = Em)', s.lead === await frets('open', 'Em'), `${s.lead}`);
  await page.evaluate(() => window.__shredder.controller.startOrRestartSong());
  const res = await page.evaluate(async () => {
    const c = window.__shredder.controller, s = window.__shredder.stageScene; const out = []; const notes = c.song.notes; const sleep = (ms) => new Promise((r) => setTimeout(r, ms)); const bassSeen = new Set();
    const SN = ['e', 'B', 'G', 'D', 'A', 'E']; const lab = (f) => !f ? 'null' : f.placements.map((q) => `${q.finger}:${SN[q.string - 1]}/${q.fret}`).join(' ');
    for (let i = 0; i < Math.min(8, notes.length); i++) {
      const n = notes[i]; while (c.audio.getCurrentTime() - c.songStartAudioTime < n.timeSec - 0.01) { await sleep(8); bassSeen.add(lab(s.bassHoldState.fingering)); }
      if (i === 3) { const wrong = (n.lane + 1) % 4; const before = s.guitarist.heldShape.join(','); const m0 = c.missesCount; /* a wrong lane inside no note's window */ }
      const h0 = c.hitsCount; c.hitRhythmLane(n.lane); out.push({ i, lane: n.lane, label: n.label, want: n.frets.join(','), held: s.guitarist.heldShape.join(','), pov: s.povViewmodel.heldShape.join(','), hit: c.hitsCount === h0 + 1 });
    }
    // a press that hits nothing must not move the hand
    const before = s.guitarist.heldShape.join(','); const m0 = c.missesCount; const tNext = notes[8] ? notes[8].timeSec : 1e9; const now = c.audio.getCurrentTime() - c.songStartAudioTime;
    let missLane = -1; if (tNext - now > 0.4) { missLane = (notes[8].lane + 2) % 4; c.hitRhythmLane(missLane); }
    const expectedBass = [...new Set(c.song.backing.filter((b) => b.bassMidi !== undefined && b.timeSec < notes[7].timeSec).map((b) => lab(window.T.F.bassNoteFingering(b.bassMidi))))];
    return { out, miss: { tried: missLane >= 0, moved: s.guitarist.heldShape.join(',') !== before, counted: c.missesCount > m0 }, bassSeen: [...bassSeen], expectedBass };
  });
  check('rhythm: every judged hit puts the note\'s own shape in both hands', res.out.every((o) => o.hit && o.held === o.want && o.pov === o.want), JSON.stringify(res.out.map((o) => `${o.label}:${o.hit ? (o.held === o.want ? 'ok' : 'WRONG ' + o.held) : 'not judged'}`)));
  check('rhythm: a press that hits nothing leaves the hand alone', !res.miss.tried || (!res.miss.moved && res.miss.counted), JSON.stringify(res.miss));
  check('rhythm: the bassist frets the song\'s bass notes', res.expectedBass.every((b) => res.bassSeen.includes(b)), `seen ${JSON.stringify(res.bassSeen)} expected ${JSON.stringify(res.expectedBass)}`);
  await page.evaluate(() => { const c = window.__shredder.controller; c.stopSong(); c.setMode('freeplay'); });

  // switches in the middle of a chord change (stepped, so the moment is exact)
  await page.addScriptTag({ path: R + '/rv_page.js' }); await page.evaluate(() => window.RV.init()); await page.addScriptTag({ path: R + '/s2/rv3_page.js' });
  const sw = await page.evaluate(() => {
    const RV = window.RV, X = window.X; X.instrument(); X.fakeClock(true); const chords = RV.chordList(); const A = chords.find((c) => c.name === 'A'), F = chords.find((c) => c.name === 'F'); const out = {};
    const finite = (kind) => { let ok = true; RV.ctx(kind).model.traverse((o) => { if (o.isBone) { const q = o.quaternion; if (![q.x, q.y, q.z, q.w].every(Number.isFinite)) ok = false; } }); return ok; };
    for (const kind of ['lead', 'pov']) {
      RV.setCam(kind === 'pov' ? 1 : 2); RV.setGuitar('strat'); X.steps(3); X.drain(kind, 4000);
      RV.s.triggerGuitarHit('down', A.frets); X.steps(40); RV.s.triggerGuitarHit('down', F.frets); X.steps(3); const midProg = RV.ctx(kind).fh.changeProgress;
      RV.setGuitar('acoustic'); let err = null; try { X.steps(1); } catch (e) { err = String(e); } const c1 = RV.ctx(kind);
      out[kind + '_guitar'] = { midProg: +midProg.toFixed(2), err, progAfter: c1.fh.changeProgress, isOn: c1.fingering() === RV.fingeringOn(c1.spec, F.frets), shown: X.shown(kind), finite: finite(kind), wristErrMm: +(c1.fh.current.wrist.distanceTo(c1.fh.placements.get(c1.fingering()).wrist) * 1000).toFixed(3) };
      RV.s.triggerGuitarHit('down', A.frets); X.steps(40); RV.s.triggerGuitarHit('down', F.frets); X.steps(3);
      document.querySelector('[data-char="devon"]').click(); err = null; try { X.steps(1); } catch (e) { err = String(e); } const c2 = RV.ctx(kind);
      out[kind + '_char'] = { err, newHand: c2.fh !== c1.fh, progAfter: c2.fh.changeProgress, isOn: c2.fingering() === RV.fingeringOn(c2.spec, F.frets), shown: X.shown(kind), finite: finite(kind), queued: c2.fh.announced.length };
      X.steps(30); document.querySelector('[data-char="alex"]').click(); X.steps(3);
    }
    return out;
  });
  for (const [k, v] of Object.entries(sw)) check(`switch mid-change (${k}): no error, hand snaps to the held chord on the new ${k.endsWith('char') ? 'rig' : 'guitar'}`, !v.err && v.isOn && v.finite && v.progAfter === 1 && v.shown === 'own', JSON.stringify(v));
  console.log(`\n${pass} ok, ${fail} failed; page errors: ${errors.filter((e) => !/404/.test(e)).slice(0, 5).join(' | ') || 'none'}`);
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
