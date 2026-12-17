import './style.css';
import { AMP_PRESETS, type PresetKey } from './audio/AmpPresets';
import { AudioEngine } from './audio/AudioEngine';
import { BandAndCrowdAudio } from './audio/BandAndCrowdAudio';
import { loadConcertAssets } from './game/AssetLoader';
import { GameController, type HudSnapshot, type SongFinishStats } from './game/GameController';
import type { LaneIndex } from './game/Songs';
import { StageScene } from './game/StageScene';
import { CHORD_BANKS } from './theory/chords';
import { RhythmHighway } from './ui/RhythmHighway';

function getRequiredEl<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing required element #${id}`);
  return el as T;
}

async function bootstrap(): Promise<void> {
  const stageContainer = getRequiredEl<HTMLDivElement>('stage-canvas');
  const rhythmCanvas = getRequiredEl<HTMLCanvasElement>('rhythmCanvas');
  const loadingOverlay = getRequiredEl<HTMLDivElement>('loadingOverlay');
  const loadingStatus = getRequiredEl<HTMLParagraphElement>('loadingStatus');
  const welcomeModal = getRequiredEl<HTMLDivElement>('welcomeModal');
  const hudRoot = getRequiredEl<HTMLDivElement>('hudRoot');
  const reticleDot = getRequiredEl<HTMLDivElement>('reticleDot');

  const assets = await loadConcertAssets((msg) => {
    loadingStatus.textContent = msg;
  });

  const audioEngine = new AudioEngine();
  const bandAndCrowdAudio = new BandAndCrowdAudio(audioEngine);
  const highway = new RhythmHighway(rhythmCanvas);

  let controller: GameController;
  let hudHidden = false;

  const stageScene = new StageScene(stageContainer, assets, {
    onPadPreset: (preset) => {
      controller.applyPreset(preset, true);
    },
    onHotspotChange: (inHotspot, nearFans, hotspotName) => {
      controller.triggerHotspotChange(inHotspot, nearFans, hotspotName);
    },
    onPointerLockChange: (locked) => {
      reticleDot.classList.toggle('hidden', !locked);
    },
  });

  const btnModeFreeplay = getRequiredEl<HTMLButtonElement>('btnModeFreeplay');
  const btnModeRhythm = getRequiredEl<HTMLButtonElement>('btnModeRhythm');
  const btnPovTps = getRequiredEl<HTMLButtonElement>('btnPovTps');
  const povTpsLabel = getRequiredEl<HTMLSpanElement>('povTpsLabel');
  const ampBadgeText = getRequiredEl<HTMLSpanElement>('ampBadgeText');
  const btnToggleDrawer = getRequiredEl<HTMLButtonElement>('btnToggleDrawer');
  const btnCloseDrawer = getRequiredEl<HTMLButtonElement>('btnCloseDrawer');
  const rigDrawer = getRequiredEl<HTMLElement>('rigDrawer');

  const btnMoveScheme = getRequiredEl<HTMLButtonElement>('btnMoveScheme');
  const moveSchemeText = getRequiredEl<HTMLSpanElement>('moveSchemeText');
  const btnCamera = getRequiredEl<HTMLButtonElement>('btnCamera');
  const cameraLabelText = getRequiredEl<HTMLSpanElement>('cameraLabelText');
  const btnMinimalHud = getRequiredEl<HTMLButtonElement>('btnMinimalHud');
  const btnHelp = getRequiredEl<HTMLButtonElement>('btnHelp');
  const btnPalmMute = getRequiredEl<HTMLButtonElement>('btnPalmMute');
  const btnBackingBand = getRequiredEl<HTMLButtonElement>('btnBackingBand');

  const hudScore = getRequiredEl<HTMLDivElement>('hudScore');
  const hudCombo = getRequiredEl<HTMLDivElement>('hudCombo');
  const hudReadout = getRequiredEl<HTMLDivElement>('hudReadout');
  const hudHypeLabel = getRequiredEl<HTMLSpanElement>('hudHypeLabel');
  const hudHypePct = getRequiredEl<HTMLSpanElement>('hudHypePct');
  const hudHypeBar = getRequiredEl<HTMLDivElement>('hudHypeBar');
  const badgeHotspot = getRequiredEl<HTMLSpanElement>('badgeHotspot');
  const badgeFans = getRequiredEl<HTMLSpanElement>('badgeFans');
  const badgeZoneHint = getRequiredEl<HTMLSpanElement>('badgeZoneHint');

  const freeplayPanel = getRequiredEl<HTMLDivElement>('freeplayPanel');
  const rhythmPanel = getRequiredEl<HTMLDivElement>('rhythmPanel');
  const chordGrid = getRequiredEl<HTMLDivElement>('chordGrid');
  const btnChordBank = getRequiredEl<HTMLButtonElement>('btnChordBank');
  const btnStrumAction = getRequiredEl<HTMLButtonElement>('btnStrumAction');
  const btnRockJump = getRequiredEl<HTMLButtonElement>('btnRockJump');

  const songSelect = getRequiredEl<HTMLSelectElement>('songSelect');
  const btnStartSong = getRequiredEl<HTMLButtonElement>('btnStartSong');
  const btnStopSong = getRequiredEl<HTMLButtonElement>('btnStopSong');
  const songProgressBar = getRequiredEl<HTMLDivElement>('songProgressBar');

  const toastContainer = getRequiredEl<HTMLDivElement>('toastContainer');
  const btnEnterStage = getRequiredEl<HTMLButtonElement>('btnEnterStage');

  const recapModal = getRequiredEl<HTMLDivElement>('recapModal');
  const recapSongTitle = getRequiredEl<HTMLHeadingElement>('recapSongTitle');
  const recapStars = getRequiredEl<HTMLDivElement>('recapStars');
  const recapScore = getRequiredEl<HTMLElement>('recapScore');
  const recapCombo = getRequiredEl<HTMLElement>('recapCombo');
  const recapAccuracy = getRequiredEl<HTMLElement>('recapAccuracy');
  const recapHype = getRequiredEl<HTMLElement>('recapHype');
  const btnRecapRetry = getRequiredEl<HTMLButtonElement>('btnRecapRetry');
  const btnRecapFreeplay = getRequiredEl<HTMLButtonElement>('btnRecapFreeplay');

  const helpModal = getRequiredEl<HTMLDivElement>('helpModal');
  const btnCloseHelp = getRequiredEl<HTMLButtonElement>('btnCloseHelp');

  const presetButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-preset]'));
  const laneButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-lane]'));

  const showToast = (msg: string, accent = '#f59e0b'): void => {
    const el = document.createElement('div');
    el.className = 'px-3 py-1 hw-strip font-mono-tech text-[11px] uppercase tracking-wider transition-all duration-300';
    el.style.borderLeftColor = accent;
    el.style.borderLeftWidth = '2px';
    el.style.color = '#f8fafc';
    el.textContent = msg;
    toastContainer.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transform = 'translateY(-6px)';
      setTimeout(() => el.remove(), 260);
    }, 1800);
  };

  let lastChordRenderSig = '';

  const renderChordsBar = (snap: HudSnapshot): void => {
    const sig = `${snap.chordBank}_${snap.moveScheme}_${snap.activeChordName}`;
    if (sig === lastChordRenderSig) return;
    lastChordRenderSig = sig;

    chordGrid.innerHTML = '';
    const list = CHORD_BANKS[snap.chordBank];
    for (const chord of list) {
      const btn = document.createElement('button');
      const isActive = chord.name === snap.activeChordName;
      btn.className = `hw-stomp ${isActive ? 'active' : ''}`;
      const keyLabel = snap.moveScheme === 'arrows' ? chord.key : chord.altKey;
      btn.innerHTML = `
        <span class="text-[11px] font-bold text-white leading-none">${chord.name}</span>
        <span class="font-mono-tech text-[9px] text-amber-400/90 mt-0.5">${keyLabel}</span>
      `;
      btn.addEventListener('click', () => {
        controller.selectAndStrumChord(chord);
      });
      chordGrid.appendChild(btn);
    }
  };

  const renderHud = (snap: HudSnapshot): void => {
    btnModeFreeplay.classList.toggle('active', snap.mode === 'freeplay');
    btnModeRhythm.classList.toggle('active', snap.mode === 'rhythm');

    freeplayPanel.classList.toggle('hidden', snap.mode !== 'freeplay');
    rhythmPanel.classList.toggle('hidden', snap.mode !== 'rhythm');

    moveSchemeText.textContent = snap.moveScheme === 'arrows' ? 'Ok Tuşları' : 'WASD';
    cameraLabelText.textContent = snap.cameraLabel;
    povTpsLabel.textContent = stageScene.getCameraMode() === 1 ? 'POV' : 'TPS';
    ampBadgeText.textContent = AMP_PRESETS[snap.preset].label.toUpperCase();

    for (const btn of presetButtons) {
      btn.classList.toggle('active', btn.dataset.preset === snap.preset);
    }

    btnPalmMute.classList.toggle('active', snap.palmMute);
    btnBackingBand.classList.toggle('active', snap.backingBandOn);
    btnChordBank.classList.toggle('active', snap.chordBank === 'power');

    hudScore.textContent = snap.score.toLocaleString('tr-TR');
    hudCombo.textContent = `${snap.combo}x`;
    hudReadout.textContent = snap.lastReadout;
    hudHypeLabel.textContent = snap.hypeLabel;
    hudHypePct.textContent = `%${snap.hypePct}`;
    hudHypeBar.style.width = `${snap.hypePct}%`;

    badgeHotspot.classList.toggle('hidden', !snap.inHotspot);
    badgeFans.classList.toggle('hidden', !snap.nearFans);
    badgeZoneHint.classList.toggle('hidden', snap.inHotspot || snap.nearFans);

    songProgressBar.style.width = `${snap.songProgressPct}%`;
    btnStartSong.textContent = snap.rhythmPlaying ? 'YENİDEN' : 'BAŞLAT';

    const laneKeys = snap.moveScheme === 'arrows' ? ['A', 'S', 'D', 'F'] : ['J', 'K', 'L', 'U'];
    laneButtons.forEach((btn, idx) => {
      const span = btn.querySelector('.lane-key');
      if (span) span.textContent = laneKeys[idx];
    });

    btnChordBank.textContent = snap.chordBank === 'open' ? 'AÇIK AKOR [Z]' : 'POWER [Z]';

    renderChordsBar(snap);
  };

  const showSongRecap = (stats: SongFinishStats): void => {
    document.exitPointerLock?.();
    recapSongTitle.textContent = stats.songTitle;
    recapStars.textContent = '★'.repeat(stats.stars) + '☆'.repeat(5 - stats.stars);
    recapScore.textContent = stats.score.toLocaleString('tr-TR');
    recapCombo.textContent = `${stats.maxCombo}x`;
    recapAccuracy.textContent = `%${stats.accuracyPct}`;
    recapHype.textContent = `%${stats.hypePct}`;
    recapModal.classList.remove('hidden');
  };

  const toggleDrawer = (): void => {
    const isHidden = rigDrawer.classList.contains('hidden');
    rigDrawer.classList.toggle('hidden', !isHidden);
    if (isHidden) document.exitPointerLock?.();
  };

  controller = new GameController(audioEngine, bandAndCrowdAudio, stageScene, highway, {
    onHudUpdate: renderHud,
    onSongFinished: showSongRecap,
    onToast: showToast,
    onToggleMinimalHud: () => {
      hudHidden = !hudHidden;
      hudRoot.style.opacity = hudHidden ? '0.04' : '1';
      hudRoot.style.pointerEvents = hudHidden ? 'none' : '';
      showToast(hudHidden ? 'SİNEMATİK MOD (H İLE AÇ)' : 'HUD AÇIK');
    },
    onToggleRigDrawer: toggleDrawer,
  });

  for (const song of controller.songs) {
    const opt = document.createElement('option');
    opt.value = song.id;
    opt.textContent = `${song.title} — ${song.difficulty} (${song.bpm} BPM)`;
    songSelect.appendChild(opt);
  }

  const dismissWelcome = (): void => {
    audioEngine.init();
    welcomeModal.classList.add('hidden');
    showToast('SAHNE SENİN — V: POV/TPS • O: RİG MENÜSÜ');
  };

  btnEnterStage.addEventListener('click', dismissWelcome);
  window.addEventListener(
    'keydown',
    () => {
      if (!welcomeModal.classList.contains('hidden')) {
        dismissWelcome();
      }
    },
    { once: true }
  );

  btnModeFreeplay.addEventListener('click', () => controller.setMode('freeplay'));
  btnModeRhythm.addEventListener('click', () => controller.setMode('rhythm'));
  btnPovTps.addEventListener('click', () => controller.togglePovTps());
  btnToggleDrawer.addEventListener('click', toggleDrawer);
  btnCloseDrawer.addEventListener('click', () => rigDrawer.classList.add('hidden'));

  btnMoveScheme.addEventListener('click', () => controller.toggleMoveScheme());
  btnCamera.addEventListener('click', () => controller.cycleCamera());
  btnMinimalHud.addEventListener('click', () => {
    hudHidden = !hudHidden;
    hudRoot.style.opacity = hudHidden ? '0.04' : '1';
  });
  btnPalmMute.addEventListener('click', () => controller.togglePalmMute());
  btnBackingBand.addEventListener('click', () => controller.toggleBackingBand());
  btnChordBank.addEventListener('click', () => controller.toggleChordBank());

  btnStrumAction.addEventListener('click', () => controller.strumActiveChord());
  btnRockJump.addEventListener('click', () => controller.triggerRockShowJump());

  for (const btn of presetButtons) {
    btn.addEventListener('click', () => {
      const key = btn.dataset.preset as PresetKey | undefined;
      if (key) controller.applyPreset(key, true);
    });
  }

  for (const btn of laneButtons) {
    btn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      const lane = Number(btn.dataset.lane) as LaneIndex;
      controller.hitRhythmLane(lane);
    });
  }

  songSelect.addEventListener('change', () => {
    controller.selectSong(songSelect.value);
    songSelect.blur();
  });

  btnStartSong.addEventListener('click', () => {
    recapModal.classList.add('hidden');
    controller.startOrRestartSong();
  });

  btnStopSong.addEventListener('click', () => controller.stopSong());

  btnRecapRetry.addEventListener('click', () => {
    recapModal.classList.add('hidden');
    controller.startOrRestartSong();
  });

  btnRecapFreeplay.addEventListener('click', () => {
    recapModal.classList.add('hidden');
    controller.setMode('freeplay');
  });

  btnHelp.addEventListener('click', () => helpModal.classList.remove('hidden'));
  btnCloseHelp.addEventListener('click', () => helpModal.classList.add('hidden'));

  document.addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement | null)?.closest('button');
    if (btn) btn.blur();
  });

  loadingOverlay.classList.add('hidden');
  welcomeModal.classList.remove('hidden');

  stageScene.start();
  controller.start();
}

if (document.readyState === 'loading') {
  window.addEventListener('DOMContentLoaded', () => void bootstrap());
} else {
  void bootstrap();
}
