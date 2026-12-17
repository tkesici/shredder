export type ChordBankKey = 'open' | 'power';

export interface ChordDefinition {
  name: string;
  key: string;
  altKey: string;
  /**
   * Array of 6 fret numbers ordered [String 1 (high), String 2, String 3, String 4, String 5, String 6 (low)]
   * -1 means muted string (X)
   */
  frets: [number, number, number, number, number, number];
}

export const CHORD_BANKS: Record<ChordBankKey, readonly ChordDefinition[]> = {
  open: [
    { name: 'E', key: 'Q', altKey: 'U', frets: [0, 0, 1, 2, 2, 0] },
    { name: 'Em', key: 'W', altKey: 'I', frets: [0, 0, 0, 2, 2, 0] },
    { name: 'A', key: 'E', altKey: 'O', frets: [0, 2, 2, 2, 0, -1] },
    { name: 'Am', key: 'R', altKey: 'P', frets: [0, 1, 2, 2, 0, -1] },
    { name: 'D', key: 'T', altKey: 'Y', frets: [2, 3, 2, 0, -1, -1] },
    { name: 'Dm', key: 'A', altKey: 'H', frets: [1, 3, 2, 0, -1, -1] },
    { name: 'G', key: 'S', altKey: 'J', frets: [3, 0, 0, 0, 2, 3] },
    { name: 'C', key: 'D', altKey: 'K', frets: [0, 1, 0, 2, 3, -1] },
    { name: 'F', key: 'F', altKey: 'L', frets: [1, 1, 2, 3, 3, 1] },
    { name: 'B7', key: 'G', altKey: 'N', frets: [2, 0, 2, 1, 2, -1] },
  ],
  power: [
    { name: 'E5', key: 'Q', altKey: 'U', frets: [-1, -1, -1, 2, 2, 0] },
    { name: 'F5', key: 'W', altKey: 'I', frets: [-1, -1, -1, 3, 3, 1] },
    { name: 'F#5', key: 'E', altKey: 'O', frets: [-1, -1, -1, 4, 4, 2] },
    { name: 'G5', key: 'R', altKey: 'P', frets: [-1, -1, -1, 5, 5, 3] },
    { name: 'A5', key: 'T', altKey: 'Y', frets: [-1, -1, 2, 2, 0, -1] },
    { name: 'B5', key: 'A', altKey: 'H', frets: [-1, -1, 4, 4, 2, -1] },
    { name: 'C5', key: 'S', altKey: 'J', frets: [-1, -1, 5, 5, 3, -1] },
    { name: 'D5', key: 'D', altKey: 'K', frets: [-1, -1, 7, 7, 5, -1] },
    { name: 'E5 (Yüksek)', key: 'F', altKey: 'L', frets: [-1, -1, 9, 9, 7, -1] },
    { name: 'G5 (Yüksek)', key: 'G', altKey: 'N', frets: [-1, -1, 12, 12, 10, -1] },
  ],
};
