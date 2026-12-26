# audit2-audio NOTES
Started Dec 26. Read-only audit of trunk acbc51e, area src/audio/* + callers. Port 5192 (dev.pid).
Read completely: AudioEngine, BandAndCrowdAudio, EffectsRack, AmpPresets, GameController; main.ts/StageScene/GameHud audio parts.
Known elsewhere (do not re-report): G2 backing toggle ignored in rhythm, G6 judge at handler time, G7 blur, G8 readout pitchOffset, E5 resume->suspend race.
Runtime plan: run1.cjs (CDP WebAudio node counts, prewarm mismatch, cold strum cost, B double toggle, visibility), run2.cjs (AudioContext unavailable).

## Results (run1.json, run2.json) — DONE
- Node graph: bounded. CDP WebAudio live nodes 76/83/88/74 at audio t=7/18/29/40 s of groove + strum/pluck every 120 ms (3053 created); 43 after idle. No leak.
- Prewarm mismatch: acoustic picked right before Enter -> isAcoustic false at click, 31 electric buffers prewarmed, 0 acoustic; cold Em strum 2.3 ms (6 synths) vs warm 0.2 ms; palm cold 2.6; bass cold 2.0.
- Double B within 30 ms: kick+hat+bass at +0.068 (new) and +0.166 (scheduled before toggle) -> flam, overlapping bass.
- Delay glide (OfflineAudioContext replica of updateParams lead->metal): 440 Hz echo -> 1567 Hz for 30 ms, 686 Hz next 70 ms.
- No Web Audio: 10 console errors from 5 keys, freeplay scores silently with no notice; notice only on Start Song.
- Visibility: hide->show (gaps 0/1/5/20 ms) fine in Chromium; show->hide gap 0 leaves ctx running while hidden (E5 re-confirmed), gaps 1/5 fine.
- Latency in headless: baseLatency 0.01, outputLatency 0.032.
Findings AU1-AU6 in final answer. Dev server stopped.
