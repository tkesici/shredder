"use strict";
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/theory/fingering.ts
var fingering_exports = {};
__export(fingering_exports, {
  BASS_NOTE_COUNT: () => BASS_NOTE_COUNT,
  OPEN_FINGERING: () => OPEN_FINGERING,
  bassFingeringFor: () => bassFingeringFor,
  bassNoteFingering: () => bassNoteFingering,
  fingeringFor: () => fingeringFor
});
module.exports = __toCommonJS(fingering_exports);

// src/theory/tunings.ts
var STRING_COUNT = 6;
var STANDARD_TUNING = [64, 59, 55, 50, 45, 40];

// src/theory/fingering.ts
var OPEN_FINGERING = { placements: [], openStrings: 0, simpler: null };
var FINGER_COUNT = 4;
var EASY_STRETCH_FRETS = 1;
var WIDE_STRETCH_FRETS = 2;
var KEY_RADIX = 26;
var BASS_STRING_COUNT = 4;
var BASS_E_PITCH_CLASS = 4;
var BASS_A_PITCH_CLASS = 9;
var BASS_HIGHEST_ROOT_FRET = 7;
function shapeKey(frets) {
  let key = 0;
  for (let s = 0; s < STRING_COUNT; s++) key = key * KEY_RADIX + frets[s] + 1;
  return key;
}
function openStringsOf(frets) {
  let mask = 0;
  for (let s = 0; s < STRING_COUNT; s++) {
    if (frets[s] === 0) mask |= 1 << s;
  }
  return mask;
}
function tip(finger, string, fret) {
  return { finger, string, fret, barreToString: string };
}
function barre(finger, fromString, toString, fret) {
  return { finger, string: fromString, fret, barreToString: toString };
}
function powerChord(rootString, rootFret) {
  return [tip(1, rootString, rootFret), tip(3, rootString - 1, rootFret + 2), tip(4, rootString - 2, rootFret + 2)];
}
var STANDARD_FINGERINGS = [
  [[0, 0, 1, 2, 2, 0], [tip(1, 3, 1), tip(2, 5, 2), tip(3, 4, 2)]],
  // E
  [[0, 0, 0, 2, 2, 0], [tip(2, 5, 2), tip(3, 4, 2)]],
  // Em
  [[0, 2, 2, 2, 0, -1], [tip(1, 4, 2), tip(2, 3, 2), tip(3, 2, 2)]],
  // A
  [[0, 1, 2, 2, 0, -1], [tip(1, 2, 1), tip(2, 4, 2), tip(3, 3, 2)]],
  // Am
  [[2, 3, 2, 0, -1, -1], [tip(1, 3, 2), tip(2, 1, 2), tip(3, 2, 3)]],
  // D
  [[1, 3, 2, 0, -1, -1], [tip(1, 1, 1), tip(2, 3, 2), tip(3, 2, 3)]],
  // Dm
  [[3, 0, 0, 0, 2, 3], [tip(1, 5, 2), tip(2, 6, 3), tip(3, 1, 3)]],
  // G
  [[0, 1, 0, 2, 3, -1], [tip(1, 2, 1), tip(2, 4, 2), tip(3, 5, 3)]],
  // C
  [[1, 1, 2, 3, 3, 1], [barre(1, 6, 1, 1), tip(2, 3, 2), tip(3, 5, 3), tip(4, 4, 3)]],
  // F
  [[2, 0, 2, 1, 2, -1], [tip(1, 4, 1), tip(2, 5, 2), tip(3, 3, 2), tip(4, 1, 2)]],
  // B7
  // Power chords on an open root keep the index and middle finger on the two fretted notes.
  [[-1, -1, -1, 2, 2, 0], [tip(1, 5, 2), tip(2, 4, 2)]],
  // E5
  [[-1, -1, 2, 2, 0, -1], [tip(1, 4, 2), tip(2, 3, 2)]],
  // A5
  [[-1, -1, -1, 3, 3, 1], powerChord(6, 1)],
  // F5
  [[-1, -1, -1, 4, 4, 2], powerChord(6, 2)],
  // F#5
  [[-1, -1, -1, 5, 5, 3], powerChord(6, 3)],
  // G5
  [[-1, -1, 4, 4, 2, -1], powerChord(5, 2)],
  // B5
  [[-1, -1, 5, 5, 3, -1], powerChord(5, 3)],
  // C5
  [[-1, -1, 7, 7, 5, -1], powerChord(5, 5)],
  // D5
  [[-1, -1, 9, 9, 7, -1], powerChord(5, 7)],
  // E5 (High)
  [[-1, -1, 12, 12, 10, -1], powerChord(5, 10)]
  // G5 (High)
];
function assignFingers(frets, lowestFret, highestFret, barreLowest, maxStretch) {
  const placements = [];
  let nextFinger = 1;
  if (barreLowest) {
    let bassMost = -1;
    let trebleMost = -1;
    for (let s = 0; s < STRING_COUNT; s++) {
      if (frets[s] !== lowestFret) continue;
      if (trebleMost < 0) trebleMost = s;
      bassMost = s;
    }
    placements.push(barre(1, bassMost + 1, trebleMost + 1, lowestFret));
    nextFinger = 2;
  }
  const firstFret = barreLowest ? lowestFret + 1 : lowestFret;
  let remaining = 0;
  for (const fret of frets) {
    if (fret >= firstFret) remaining++;
  }
  for (let fret = firstFret; fret <= highestFret; fret++) {
    for (let s = STRING_COUNT - 1; s >= 0; s--) {
      if (frets[s] !== fret) continue;
      const perFret = fret - lowestFret + 1;
      const finger = Math.max(nextFinger, Math.min(perFret, FINGER_COUNT - remaining + 1));
      if (finger > FINGER_COUNT || perFret - finger > maxStretch) return null;
      placements.push(tip(finger, s + 1, fret));
      nextFinger = finger + 1;
      remaining--;
    }
  }
  return placements;
}
function assignCompressed(frets, lowestFret, highestFret) {
  const placements = [];
  let nextFinger = 1;
  for (let fret = lowestFret; fret <= highestFret && nextFinger <= FINGER_COUNT; fret++) {
    let bassMost = -1;
    let trebleMost = -1;
    for (let s = 0; s < STRING_COUNT; s++) {
      if (frets[s] !== fret) continue;
      if (trebleMost < 0) trebleMost = s;
      bassMost = s;
    }
    if (bassMost < 0) continue;
    const finger = Math.min(FINGER_COUNT, Math.max(nextFinger, fret - lowestFret + 1));
    placements.push(barre(finger, bassMost + 1, trebleMost + 1, fret));
    nextFinger = finger + 1;
  }
  return placements;
}
function deriveFingering(frets) {
  let lowestFret = Infinity;
  let highestFret = 0;
  for (const fret of frets) {
    if (fret <= 0) continue;
    lowestFret = Math.min(lowestFret, fret);
    highestFret = Math.max(highestFret, fret);
  }
  if (highestFret === 0) return OPEN_FINGERING;
  let stoppedAtLowest = 0;
  let bassMost = -1;
  for (let s = 0; s < STRING_COUNT; s++) {
    if (frets[s] !== lowestFret) continue;
    stoppedAtLowest++;
    bassMost = s;
  }
  let openUnderBarre = false;
  for (let s = 0; s <= bassMost; s++) openUnderBarre ||= frets[s] === 0;
  const canBarre = stoppedAtLowest >= 2;
  const placements = (canBarre && !openUnderBarre ? assignFingers(frets, lowestFret, highestFret, true, EASY_STRETCH_FRETS) : null) ?? assignFingers(frets, lowestFret, highestFret, false, EASY_STRETCH_FRETS) ?? (canBarre && !openUnderBarre ? assignFingers(frets, lowestFret, highestFret, true, WIDE_STRETCH_FRETS) : null) ?? assignFingers(frets, lowestFret, highestFret, false, WIDE_STRETCH_FRETS) ?? (canBarre ? assignFingers(frets, lowestFret, highestFret, true, WIDE_STRETCH_FRETS) : null) ?? assignCompressed(frets, lowestFret, highestFret);
  return { placements, openStrings: openStringsOf(frets), simpler: null };
}
var guitarFingerings = new Map(
  STANDARD_FINGERINGS.map(([frets, placements]) => [shapeKey(frets), { placements, openStrings: openStringsOf(frets), simpler: null }])
);
var bassFingerings = /* @__PURE__ */ new Map();
var bassNoteFingerings = /* @__PURE__ */ new Map();
function fingeringFor(frets) {
  const key = shapeKey(frets);
  let fingering = guitarFingerings.get(key);
  if (!fingering) {
    fingering = deriveFingering(frets);
    guitarFingerings.set(key, fingering);
  }
  return fingering;
}
function bassRootPlacement(midi) {
  const pitchClass = (midi % 12 + 12) % 12;
  const onE = (pitchClass - BASS_E_PITCH_CLASS + 12) % 12;
  const onA = (pitchClass - BASS_A_PITCH_CLASS + 12) % 12;
  const playable = (fret) => fret >= 1 && fret <= BASS_HIGHEST_ROOT_FRET;
  const useA = playable(onA) && (!playable(onE) || onA < onE);
  return tip(1, useA ? 5 : 6, useA ? onA : onE);
}
function bassFingeringFor(frets) {
  const key = shapeKey(frets);
  let fingering = bassFingerings.get(key);
  if (fingering) return fingering;
  const highestBassString = STRING_COUNT - BASS_STRING_COUNT + 1;
  const onGuitar = fingeringFor(frets).placements;
  const placements = [];
  for (const placement of onGuitar) {
    if (placement.string < highestBassString) continue;
    placements.push({ ...placement, barreToString: Math.max(placement.barreToString, highestBassString) });
  }
  let rootString = STRING_COUNT - 1;
  while (rootString > 0 && frets[rootString] < 0) rootString--;
  const root = bassNoteFingering(STANDARD_TUNING[rootString] + frets[rootString]);
  if (onGuitar.length === 0) fingering = OPEN_FINGERING;
  else if (placements.length === 0) fingering = root;
  else {
    const openStrings = openStringsOf(frets) & (1 << BASS_STRING_COUNT) - 1 << STRING_COUNT - BASS_STRING_COUNT;
    const rootAlone = frets[rootString] === 0 ? OPEN_FINGERING : root;
    fingering = { placements, openStrings, simpler: placements.length > 1 ? rootAlone : null };
  }
  bassFingerings.set(key, fingering);
  return fingering;
}
var BASS_NOTE_COUNT = 12;
function bassNoteFingering(midi) {
  const pitchClass = (midi % 12 + 12) % 12;
  let fingering = bassNoteFingerings.get(pitchClass);
  if (!fingering) {
    fingering = { placements: [bassRootPlacement(midi)], openStrings: 0, simpler: null };
    bassNoteFingerings.set(pitchClass, fingering);
  }
  return fingering;
}
