# audit2-engine notes
Started; dev server 5193 pid 27407
Done (read-only audit, trunk acbc51e). Findings EN1-EN3 confirmed at runtime; governor simulated in node (govsim.cjs) - no oscillation defect found.
EN1 context restore loses PMREM env map (env contribution 12.1 -> 0 mean px), also when lost during boot (ctx2*.log). 
EN2 DPR change not followed (pr stays 1 at DPR 2; ctx.log).
EN3 two rAF loops: stage updates before controller; order flips after hide/show (order.log).
Server stopped.
