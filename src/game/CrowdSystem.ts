import * as THREE from 'three';

interface FanAgent {
  x: number;
  z: number;
  baseScale: number;
  phase: number;
  speedMul: number;
  currentYaw: number;
  hasStickL: boolean;
  hasStickR: boolean;
}

interface FloatingSpark {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
}

const SHIRT_PALETTE = [
  0xec4899,
  0x8b5cf6,
  0x3b82f6,
  0x06b6d4,
  0xf59e0b,
  0xef4444,
  0x10b981,
  0xf97316,
  0xe2e8f0,
  0x6366f1,
];

const GLOW_PALETTE = [0x38bdf8, 0xf472b6, 0xfacc15, 0xa855f7, 0x34d399, 0xfb7185];

/**
 * Instanced 3D concert audience that turns toward the guitarist, jumps on beats,
 * waves glowing lightsticks, and explodes with excitement near the guitarist.
 */
export class CrowdSystem {
  public readonly root = new THREE.Group();
  private readonly fans: FanAgent[] = [];
  private readonly count: number;

  private readonly bodyMesh: THREE.InstancedMesh;
  private readonly headMesh: THREE.InstancedMesh;
  private readonly leftArmMesh: THREE.InstancedMesh;
  private readonly rightArmMesh: THREE.InstancedMesh;
  private readonly stickMesh: THREE.InstancedMesh;

  private readonly dummy = new THREE.Object3D();
  private readonly sparks: FloatingSpark[] = [];
  private readonly sparkGroup = new THREE.Group();
  private readonly sparkGeo = new THREE.OctahedronGeometry(0.11, 0);

  constructor() {
    // Generate semi-circular stadium crowd rows in front of the stage (z = 7.1 .. 21.5)
    const positions: Array<{ x: number; z: number }> = [];
    const rows = 8;
    for (let r = 0; r < rows; r++) {
      const z = 7.1 + r * 1.85;
      const halfSpan = 8.4 + r * 0.95;
      const cols = 14 + r * 2;
      for (let c = 0; c < cols; c++) {
        const frac = cols === 1 ? 0.5 : c / (cols - 1);
        const x = -halfSpan + frac * (halfSpan * 2) + (Math.random() - 0.5) * 0.7;
        const zJitter = z + (Math.random() - 0.5) * 0.65;
        positions.push({ x, z: zJitter });
      }
    }

    this.count = positions.length;

    const bodyGeo = new THREE.BoxGeometry(0.46, 0.76, 0.28);
    const bodyMat = new THREE.MeshStandardMaterial({ roughness: 0.75, metalness: 0.1 });
    this.bodyMesh = new THREE.InstancedMesh(bodyGeo, bodyMat, this.count);
    this.bodyMesh.castShadow = true;
    this.bodyMesh.receiveShadow = true;

    const headGeo = new THREE.BoxGeometry(0.28, 0.28, 0.28);
    const headMat = new THREE.MeshStandardMaterial({ color: 0xe5b899, roughness: 0.65 });
    this.headMesh = new THREE.InstancedMesh(headGeo, headMat, this.count);
    this.headMesh.castShadow = true;

    const armGeo = new THREE.BoxGeometry(0.12, 0.48, 0.12);
    const armMat = new THREE.MeshStandardMaterial({ roughness: 0.7 });
    this.leftArmMesh = new THREE.InstancedMesh(armGeo, armMat, this.count);
    this.rightArmMesh = new THREE.InstancedMesh(armGeo, armMat, this.count);

    const stickGeo = new THREE.CylinderGeometry(0.032, 0.032, 0.42, 6);
    const stickMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.stickMesh = new THREE.InstancedMesh(stickGeo, stickMat, this.count);

    const color = new THREE.Color();
    const skinTones = [0xf2c9a5, 0xd9a17b, 0xba7c55, 0xf7d7c0, 0x8d5538];

    for (let i = 0; i < this.count; i++) {
      const p = positions[i];
      this.fans.push({
        x: p.x,
        z: p.z,
        baseScale: 0.9 + Math.random() * 0.24,
        phase: Math.random() * Math.PI * 2,
        speedMul: 0.85 + Math.random() * 0.35,
        currentYaw: Math.PI,
        hasStickL: Math.random() > 0.45,
        hasStickR: Math.random() > 0.25,
      });

      color.setHex(SHIRT_PALETTE[i % SHIRT_PALETTE.length]);
      this.bodyMesh.setColorAt(i, color);
      this.leftArmMesh.setColorAt(i, color);
      this.rightArmMesh.setColorAt(i, color);

      color.setHex(skinTones[i % skinTones.length]);
      this.headMesh.setColorAt(i, color);

      color.setHex(GLOW_PALETTE[(i * 3) % GLOW_PALETTE.length]);
      this.stickMesh.setColorAt(i, color);
    }

    this.root.add(
      this.bodyMesh,
      this.headMesh,
      this.leftArmMesh,
      this.rightArmMesh,
      this.stickMesh,
      this.sparkGroup
    );
  }

  /**
   * Launch colorful hype sparks from the crowd in front of the guitarist.
   */
  public spawnCheerBurst(targetX: number, targetZ: number, amount = 12, colorHex?: number): void {
    for (let i = 0; i < amount; i++) {
      const col = colorHex ?? GLOW_PALETTE[Math.floor(Math.random() * GLOW_PALETTE.length)];
      const mat = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.95 });
      const mesh = new THREE.Mesh(this.sparkGeo, mat);
      mesh.position.set(
        targetX + (Math.random() - 0.5) * 7.5,
        1.4 + Math.random() * 0.8,
        Math.max(6.8, targetZ + 2.5 + Math.random() * 4.5)
      );
      this.sparkGroup.add(mesh);
      this.sparks.push({
        mesh,
        vx: (Math.random() - 0.5) * 2.2,
        vy: 3.4 + Math.random() * 3.8,
        vz: (Math.random() - 0.5) * 1.8 - 0.4,
        life: 0,
        maxLife: 0.85 + Math.random() * 0.6,
      });
    }
  }

  public update(
    dt: number,
    elapsed: number,
    guitaristX: number,
    guitaristZ: number,
    hype: number,
    beatPulse: number
  ): void {
    const d = this.dummy;
    const baseJump = 0.05 + hype * 0.34 + beatPulse * 0.16;

    for (let i = 0; i < this.count; i++) {
      const fan = this.fans[i];

      // Smoothly turn fan toward guitarist's position on stage
      const dx = guitaristX - fan.x;
      const dz = guitaristZ - fan.z;
      const targetYaw = Math.atan2(dx, dz);
      let diff = targetYaw - fan.currentYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      fan.currentYaw += diff * Math.min(1, dt * 4.5);

      // Fans close to where the guitarist stands jump noticeably higher!
      const distSq = dx * dx + dz * dz;
      const proximityBoost = Math.max(0, 1 - Math.sqrt(distSq) / 11.5);
      const jumpFreq = (3.6 + hype * 5.2) * fan.speedMul;
      const bounce = Math.max(0, Math.sin(elapsed * jumpFreq + fan.phase));
      const jumpY = bounce * (baseJump + proximityBoost * 0.36);

      const s = fan.baseScale;
      const hipY = 0.62 * s + jumpY;

      // Torso
      d.position.set(fan.x, hipY, fan.z);
      d.rotation.set(Math.sin(elapsed * 4 + fan.phase) * 0.08 * hype, fan.currentYaw, 0);
      d.scale.setScalar(s);
      d.updateMatrix();
      this.bodyMesh.setMatrixAt(i, d.matrix);

      // Head
      d.position.set(fan.x, hipY + 0.56 * s, fan.z);
      d.rotation.set(beatPulse * 0.15, fan.currentYaw, 0);
      d.scale.setScalar(s);
      d.updateMatrix();
      this.headMesh.setMatrixAt(i, d.matrix);

      // Arms waving up in excitement
      const waveAngle = Math.sin(elapsed * (5.2 + hype * 4.8) + fan.phase) * (0.28 + hype * 0.42);
      const raiseBias = 2.15 + hype * 0.72 + proximityBoost * 0.45;
      const cosY = Math.cos(fan.currentYaw);
      const sinY = Math.sin(fan.currentYaw);

      // Left arm
      const lx = fan.x - cosY * 0.3 * s;
      const lz = fan.z + sinY * 0.3 * s;
      d.position.set(lx, hipY + 0.34 * s, lz);
      d.rotation.set(raiseBias + waveAngle, fan.currentYaw, 0.2);
      d.scale.setScalar(s);
      d.updateMatrix();
      this.leftArmMesh.setMatrixAt(i, d.matrix);

      // Right arm
      const rx = fan.x + cosY * 0.3 * s;
      const rz = fan.z - sinY * 0.3 * s;
      d.position.set(rx, hipY + 0.34 * s, rz);
      d.rotation.set(raiseBias - waveAngle, fan.currentYaw, -0.2);
      d.scale.setScalar(s);
      d.updateMatrix();
      this.rightArmMesh.setMatrixAt(i, d.matrix);

      // Glowstick held above right hand
      if (fan.hasStickR || hype > 0.35) {
        const stickLift = 0.66 * s + Math.max(0, Math.sin(elapsed * 7 + fan.phase)) * 0.12;
        d.position.set(rx + sinY * 0.15, hipY + stickLift, rz + cosY * 0.15);
        d.rotation.set(waveAngle * 0.7, fan.currentYaw, -0.25);
        const glowScale = s * (0.65 + hype * 0.7 + beatPulse * 0.3);
        d.scale.setScalar(glowScale);
      } else {
        d.position.set(fan.x, -5, fan.z);
        d.scale.setScalar(0.001);
      }
      d.updateMatrix();
      this.stickMesh.setMatrixAt(i, d.matrix);
    }

    this.bodyMesh.instanceMatrix.needsUpdate = true;
    this.headMesh.instanceMatrix.needsUpdate = true;
    this.leftArmMesh.instanceMatrix.needsUpdate = true;
    this.rightArmMesh.instanceMatrix.needsUpdate = true;
    this.stickMesh.instanceMatrix.needsUpdate = true;

    // Update rising crowd cheer sparks
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const sp = this.sparks[i];
      sp.life += dt;
      if (sp.life >= sp.maxLife) {
        this.sparkGroup.remove(sp.mesh);
        (sp.mesh.material as THREE.Material).dispose();
        this.sparks.splice(i, 1);
        continue;
      }
      sp.mesh.position.x += sp.vx * dt;
      sp.mesh.position.y += sp.vy * dt;
      sp.mesh.position.z += sp.vz * dt;
      sp.vy -= 4.2 * dt;
      sp.mesh.rotation.y += dt * 5;
      sp.mesh.rotation.x += dt * 3;
      const fade = 1 - sp.life / sp.maxLife;
      (sp.mesh.material as THREE.MeshBasicMaterial).opacity = fade;
      sp.mesh.scale.setScalar(0.7 + fade * 0.8);
    }
  }
}
