import type { GuitarGeometrySpec } from './AssetLoader';

/**
 * Where things are on a guitar's neck, derived from its measured spec. Everything is in normalised
 * guitar space (metres; headstock +X, bass side +Y, strings side +Z).
 *
 * Strings are numbered as on a six-string guitar, 1 (high E) to 6 (low E), whatever the instrument;
 * a course is what a finger actually stops: one string, or a pair on a 12-string.
 */

const SIX_STRINGS = 6;
/** Multiple of the nut-to-5th-fret distance up to which the back of the neck runs straight; the heel starts beyond. */
const STRAIGHT_BACK_LIMIT = 1.6;

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/** X of fret wire `fret`; fret 0 is the nut. Fractional frets interpolate along the scale. */
export function fretWireX(spec: GuitarGeometrySpec, fret: number): number {
  return spec.nutX - spec.scaleLength * (1 - 2 ** (-fret / 12));
}

/** Number of separately fretted and picked courses (a 12-string has six pairs). */
export function courseCount(spec: GuitarGeometrySpec): number {
  return spec.stringCount > SIX_STRINGS ? spec.stringCount / 2 : spec.stringCount;
}

/**
 * Course index (0 on the bass side) that carries a six-string string number. A four-string bass
 * carries strings 6 to 3; the two it lacks map to its highest course.
 */
export function courseOfString(spec: GuitarGeometrySpec, string: number): number {
  return Math.min(SIX_STRINGS - string, courseCount(spec) - 1);
}

/** Fraction of the way from the nut (0) to the saddle (1). */
function towardBridge(spec: GuitarGeometrySpec, x: number): number {
  return (spec.nutX - x) / (spec.nutX - spec.bridgeX);
}

/** Fraction of the way from the nut (0) to the 12th fret (1). */
function towardFret12(spec: GuitarGeometrySpec, x: number): number {
  return (spec.nutX - x) / (spec.nutX - spec.fret12X);
}

/** Y of a course's centre at X; the courses fan out from the nut span to the saddle span. */
export function courseY(spec: GuitarGeometrySpec, course: number, x: number): number {
  const courses = courseCount(spec);
  const span = lerp(spec.stringSpanNut, spec.stringSpanBridge, towardBridge(spec, x));
  return spec.neckCenterY + (courses > 1 ? 0.5 - course / (courses - 1) : 0) * span;
}

/** Z of the plane the undersides of the strings lie in, at X. */
export function stringPlaneZ(spec: GuitarGeometrySpec, x: number): number {
  return lerp(spec.stringZNut, spec.stringZBridge, towardBridge(spec, x));
}

/** Z of the top of a course's open string at X. */
export function openStringTopZ(spec: GuitarGeometrySpec, course: number, x: number): number {
  return stringPlaneZ(spec, x) + 2 * spec.stringRadii[course];
}

/** Half the fretboard width at X. */
export function neckHalfWidth(spec: GuitarGeometrySpec, x: number): number {
  return lerp(spec.neckHalfWidthNut, spec.neckHalfWidth12, towardFret12(spec, x));
}

/** Z of the fretboard surface at (X, Y), following its crown. */
export function fretboardZ(spec: GuitarGeometrySpec, x: number, y: number): number {
  const across = (y - spec.neckCenterY) / neckHalfWidth(spec, x);
  return lerp(spec.fretboardZNut, spec.fretboardZ12, towardFret12(spec, x)) - spec.fretboardCrown * across * across;
}

/**
 * Z of the top of a course's string at X while it is held down behind a fret: it lies on the fret
 * crowns, and never higher than it would be open.
 */
export function frettedStringTopZ(spec: GuitarGeometrySpec, course: number, x: number): number {
  const onFrets = fretboardZ(spec, x, courseY(spec, course, x)) + spec.fretHeight + 2 * spec.stringRadii[course];
  return Math.min(onFrets, openStringTopZ(spec, course, x));
}

/** Z of the back of the neck on its centreline at X. Only meaningful up to the heel. */
export function neckBackCentreZ(spec: GuitarGeometrySpec, x: number): number {
  // Measured just below the nut and at the 5th fret; the back is straight between and a little beyond.
  const fret5Distance = spec.scaleLength * (1 - 2 ** (-5 / 12));
  const toFret5 = Math.min((spec.nutX - x) / fret5Distance, STRAIGHT_BACK_LIMIT);
  return lerp(spec.neckBackZNut, spec.neckBackZ, toFret5);
}

/** Z of the back of the neck at (X, Y), from its measured cross-section. Y is clamped to the neck's width. */
export function neckBackZ(spec: GuitarGeometrySpec, x: number, y: number): number {
  const profile = spec.neckBackProfile;
  const last = profile.length - 1;
  const across = Math.min(Math.abs(y - spec.neckCenterY) / neckHalfWidth(spec, x), 1) * last;
  const i = Math.min(Math.floor(across), last - 1);
  const depthShare = lerp(profile[i], profile[i + 1], across - i);
  const boardZ = lerp(spec.fretboardZNut, spec.fretboardZ12, towardFret12(spec, x));
  return boardZ - (boardZ - neckBackCentreZ(spec, x)) * depthShare;
}
