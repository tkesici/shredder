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

// src/theory/chords.ts
var chords_exports = {};
__export(chords_exports, {
  CHORD_BANKS: () => CHORD_BANKS
});
module.exports = __toCommonJS(chords_exports);
var CHORD_BANKS = {
  open: [
    { name: "E", code: "KeyQ", altCode: "KeyY", frets: [0, 0, 1, 2, 2, 0] },
    { name: "Em", code: "KeyW", altCode: "KeyU", frets: [0, 0, 0, 2, 2, 0] },
    { name: "A", code: "KeyE", altCode: "KeyI", frets: [0, 2, 2, 2, 0, -1] },
    { name: "Am", code: "KeyR", altCode: "KeyP", frets: [0, 1, 2, 2, 0, -1] },
    { name: "D", code: "KeyT", altCode: "KeyR", frets: [2, 3, 2, 0, -1, -1] },
    { name: "Dm", code: "KeyA", altCode: "KeyT", frets: [1, 3, 2, 0, -1, -1] },
    { name: "G", code: "KeyS", altCode: "KeyJ", frets: [3, 0, 0, 0, 2, 3] },
    { name: "C", code: "KeyD", altCode: "KeyK", frets: [0, 1, 0, 2, 3, -1] },
    { name: "F", code: "KeyF", altCode: "KeyL", frets: [1, 1, 2, 3, 3, 1] },
    { name: "B7", code: "KeyG", altCode: "KeyN", frets: [2, 0, 2, 1, 2, -1] }
  ],
  power: [
    { name: "E5", code: "KeyQ", altCode: "KeyY", frets: [-1, -1, -1, 2, 2, 0] },
    { name: "F5", code: "KeyW", altCode: "KeyU", frets: [-1, -1, -1, 3, 3, 1] },
    { name: "F#5", code: "KeyE", altCode: "KeyI", frets: [-1, -1, -1, 4, 4, 2] },
    { name: "G5", code: "KeyR", altCode: "KeyP", frets: [-1, -1, -1, 5, 5, 3] },
    { name: "A5", code: "KeyT", altCode: "KeyR", frets: [-1, -1, 2, 2, 0, -1] },
    { name: "B5", code: "KeyA", altCode: "KeyT", frets: [-1, -1, 4, 4, 2, -1] },
    { name: "C5", code: "KeyS", altCode: "KeyJ", frets: [-1, -1, 5, 5, 3, -1] },
    { name: "D5", code: "KeyD", altCode: "KeyK", frets: [-1, -1, 7, 7, 5, -1] },
    { name: "E5 (High)", code: "KeyF", altCode: "KeyL", frets: [-1, -1, 9, 9, 7, -1] },
    { name: "G5 (High)", code: "KeyG", altCode: "KeyN", frets: [-1, -1, 12, 12, 10, -1] }
  ]
};
