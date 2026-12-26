# mat-3 (closing stage of the materials brief, track look, port 5198)
Started from wf/look 97a4f4f. Published 71e2ee7.
Done (71e2ee7):
- F1: detail atlas anisotropy 8 -> 2, pedal print 4 -> 1 in the minimal tier (setGuitarDetailMinimalTier / setStompboxMinimalTier,
  called from StageScene's tier hook, 2 lines + import). Verified job c3: full 8/4, minimal 2/1, back 8/4, programs 72 = 72, links 0, glErr 0.
- F2: CREDITS line for generated maps; Poly Haven line narrowed.
- F3: thumbs regenerated via ?thumbs (out/c3, out/c4); sheet out/s_thumbs.jpg looked at.
- F4: Ibanez body roughness 0.15 -> 0.24 (bake_ibanez3.py); acoustic/classical head metal keeps original albedo (dark = plastic,
  rest metal rough 0.3) via bake_all3.py head_metal; cymbal land 0.2 -> 0.28 tried: clip% unchanged (c_top 1.06 vs 1.08), reverted.
  Sheets out/s1.jpg, out/s2.jpg looked at.
- F6: classical gold buttons back (same change). F7: pill shows 'preparing' on retry after failure, 'ready' on success.
- Rejected: F5 (nit, no moire, would need a separate material), F8 (history rewrite of a published branch; squash at merge).
Bake pipeline (mat-1/bake) reproduces the shipped acoustic GLB byte-identically before the change.
Next: logic test, prod check, minimal perf.
Checks on 71e2ee7: tsc clean, npm run build ok (dist 12,112,540 B vs trunk 11,591,298 = +521 KB), logic test 83/83 0 errors (logic.log),
prodcheck boot 11.7 s errors [] (prod.log). Minimal-tier perf NOT re-measured (usage 18.27/20 at 15:17 UTC; the change only removes taps).
Servers stopped. Stage finished.
