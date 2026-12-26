# audit2-gameplay NOTES
Started Dec 26. Read-only audit of trunk acbc51e. Port 5191 (dev server pid in dev.pid).
Re-check G1-G18,E5 from ../audit-gameplay/FINDINGS.md.
Run1 (run1.cjs, out/run1.json) done: still there G1,G2,G3,G4(a,b,d),G5,G6,G7,G8,G10,G13,G16,G17,E5. Context loss: no message, restore works (out/r1_after_restore.jpg).
Reading: G12 fixed (toast container moved out of hudRoot, z-55). G9 code unchanged. G11 code unchanged (150 ms throttle both places).
Next: run2 = launch layouts G15/G18/G11/G9/G12/G14 + POV aside panel.
Run2 (run2.cjs, out/run2.json, out/r2_sheet.jpg looked at) done: still there G9,G11(8 switches synthetic),G14,G15 (568x320 Enter top 322>320; POV aside panel 568x320 bottom 347>320),G18. G12 fixed (toast z55 outside hudRoot).
Next: run3 = stage-ready pill vs pending pick.
Run3: pill says 'Stage Ready · 100%' while Maya pick loads; Enter waits 1953 ms showing 'Setting the stage...'. Server stopped. Final answer delivered.
