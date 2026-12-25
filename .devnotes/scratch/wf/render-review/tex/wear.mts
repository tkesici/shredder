import { getStageWearTexture, STAGE_WEAR_EXTENT } from '/home/user/shredder/.claude/worktrees/wf_389f7c72-29e-1/src/game/StageTextures.ts';
import { writeFileSync } from 'node:fs';
const t = getStageWearTexture();
const { data, width, height } = t.image as { data: Uint8Array; width: number; height: number };
const g = Buffer.alloc(width * height);
for (let i = 0; i < width * height; i++) g[i] = data[i * 4 + 1];
writeFileSync('wear.pgm', Buffer.concat([Buffer.from(`P5\n${width} ${height}\n255\n`), g]));
let mn = 255, mx = 0, sum = 0; for (const v of g) { mn = Math.min(mn, v); mx = Math.max(mx, v); sum += v; }
console.log(JSON.stringify({ width, height, min: mn / 255, max: mx / 255, mean: sum / g.length / 255, texelCm: [STAGE_WEAR_EXTENT.width / width * 100, STAGE_WEAR_EXTENT.depth / height * 100], repeat: [t.repeat.x, t.repeat.y], wrap: [t.wrapS, t.wrapT], aniso: t.anisotropy, colorSpace: t.colorSpace }));
