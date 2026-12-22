import * as THREE from 'three';
import type { VenueId } from './AssetLoader';
import { getSoftGlowTexture } from './StageTextures';

/** Shared stage-rig layout so the arena truss and the light fixtures always line up. */
export const STAGE_RIG = {
  halfWidth: 8.4,
  frontZ: 4.4,
  midZ: -0.5,
  backZ: -4.4,
} as const;

/** Height of the overhead truss above the stage deck for each venue. */
export function getTrussClearance(venueId: VenueId): number {
  return venueId === 'club' ? 5.2 : 7.0;
}

interface VenueMood {
  hemiSky: number;
  hemiGround: number;
  hemiIntensity: number;
  keyColor: number;
  keyIntensity: number;
  followIntensity: number;
  rimLeft: number;
  rimRight: number;
  rimIntensity: number;
  washIntensity: number;
  /** Colours the moving heads, washes and audience blinders cycle through on every downbeat. */
  palette: readonly number[];
  beamGain: number;
  houseColor: number;
  houseIntensity: number;
  /** Follow-spot position (front of house), kept inside the venue shell. */
  followY: number;
  followZ: number;
}

const VENUE_MOODS: Record<VenueId, VenueMood> = {
  hall: {
    hemiSky: 0x39415e,
    hemiGround: 0x15110f,
    hemiIntensity: 0.55,
    keyColor: 0xffe9cf,
    keyIntensity: 1.55,
    followIntensity: 2.8,
    rimLeft: 0xff3d9a,
    rimRight: 0x3d7bff,
    rimIntensity: 0.95,
    washIntensity: 5.0,
    palette: [0xff2d78, 0x3d6bff, 0xffa31a, 0x8a4dff],
    beamGain: 1.0,
    houseColor: 0x8fa6ff,
    houseIntensity: 9,
    followY: 8.4,
    followZ: 13.5,
  },
  club: {
    hemiSky: 0x4a2a22,
    hemiGround: 0x140c0a,
    hemiIntensity: 0.5,
    keyColor: 0xffd9b0,
    keyIntensity: 1.25,
    followIntensity: 2.6,
    rimLeft: 0xff2a2a,
    rimRight: 0xff8a1f,
    rimIntensity: 0.8,
    washIntensity: 4.6,
    palette: [0xff2424, 0xff7a14, 0xd41f6a, 0xffb020],
    beamGain: 0.8,
    houseColor: 0xff7a3c,
    houseIntensity: 7,
    followY: 6.2,
    followZ: 11.0,
  },
  festival: {
    hemiSky: 0x2b3f6b,
    hemiGround: 0x0d1210,
    hemiIntensity: 0.65,
    keyColor: 0xf2f0ff,
    keyIntensity: 1.5,
    followIntensity: 2.9,
    rimLeft: 0x19d3ff,
    rimRight: 0xa24dff,
    rimIntensity: 1.05,
    washIntensity: 5.4,
    palette: [0x19d3ff, 0xa24dff, 0x2cff9a, 0xffffff, 0xff3db8],
    beamGain: 1.2,
    houseColor: 0x7fd0ff,
    houseIntensity: 11,
    followY: 9.0,
    followZ: 14.0,
  },
};

const MOVER_COUNT = 6;
const WASH_COUNT = 2;
const BEAM_COUNT = MOVER_COUNT + WASH_COUNT;
const BLINDER_COUNT = 4;
const LENS_COUNT = BEAM_COUNT + BLINDER_COUNT;
const DOWN = new THREE.Vector3(0, -1, 0);
/** Drop tube from the truss bottom chord to each fixture's pivot. */
const HANGER_LENGTH = 0.36;
const TRUSS_HALF_HEIGHT = 0.15;

const BEAM_VERTEX_SHADER = /* glsl */ `
  varying float vAlong;
  varying float vFacing;
  varying vec3 vColor;
  void main() {
    mat4 beamMatrix = modelMatrix * instanceMatrix;
    vec4 worldPos = beamMatrix * vec4(position, 1.0);
    vec3 apex = beamMatrix[3].xyz;
    vec3 axis = normalize((beamMatrix * vec4(0.0, -1.0, 0.0, 0.0)).xyz);
    vec3 radial = normalize(worldPos.xyz - (apex + axis * dot(worldPos.xyz - apex, axis)) + axis * 1e-4);
    vec3 toEye = normalize(cameraPosition - worldPos.xyz);
    vAlong = -position.y;
    vFacing = abs(dot(radial, toEye));
    vColor = instanceColor;
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

// Silhouette edges fade out (soft volumetric look) and the shaft thins toward its far end.
const BEAM_FRAGMENT_SHADER = /* glsl */ `
  varying float vAlong;
  varying float vFacing;
  varying vec3 vColor;
  void main() {
    float core = vFacing * vFacing;
    float falloff = pow(1.0 - vAlong, 1.6) * 0.9 + (1.0 - vAlong) * 0.1;
    gl_FragColor = vec4(vColor * core * falloff, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

/**
 * Persistent concert lighting rig shared by all venues.
 *
 * Real-time cost is fixed: 8 lights (hemisphere, 3 directional, 3 spot, 1 point) and a single
 * shadow map. Everything else that sells the show -- moving-head shafts, floor pools, lenses and
 * audience blinders -- is unlit additive instancing (4 draw calls). Light counts never change
 * between venues, so switching venue only retints the rig and never recompiles a shader.
 */
export class StageLightRig {
  public readonly root = new THREE.Group();

  private readonly stageY: number;
  private readonly hemi = new THREE.HemisphereLight(0xffffff, 0x000000, 0.5);
  private readonly key = new THREE.DirectionalLight(0xffffff, 1);
  private readonly rimLeft = new THREE.DirectionalLight(0xffffff, 1);
  private readonly rimRight = new THREE.DirectionalLight(0xffffff, 1);
  private readonly followSpot = new THREE.SpotLight(0xfff6e8, 2.5, 0, 0.13, 0.55, 0);
  private readonly washes: THREE.SpotLight[] = [];
  private readonly house = new THREE.PointLight(0xffffff, 8, 26, 1.4);

  private readonly beams: THREE.InstancedMesh;
  private readonly pools: THREE.InstancedMesh;
  private readonly heads: THREE.InstancedMesh;
  private readonly hangers: THREE.InstancedMesh;
  private readonly lenses: THREE.InstancedMesh;

  private mood: VenueMood = VENUE_MOODS.hall;
  private trussY = 0;
  private readonly beamOrigins: THREE.Vector3[] = [];
  private readonly beamColors: THREE.Color[] = [];
  private paletteStep = 0;
  private lastBeatPulse = 0;
  private fanToCrowd = 0;

  private readonly tmpTarget = new THREE.Vector3();
  private readonly tmpDir = new THREE.Vector3();
  private readonly tmpPos = new THREE.Vector3();
  private readonly tmpQuat = new THREE.Quaternion();
  private readonly tmpScale = new THREE.Vector3();
  private readonly tmpMat = new THREE.Matrix4();
  private readonly tmpColor = new THREE.Color();
  private readonly flatQuat = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);

  constructor(stageY: number) {
    this.stageY = stageY;

    this.key.castShadow = true;
    this.key.shadow.mapSize.set(1024, 1024);
    const shadowCam = this.key.shadow.camera;
    shadowCam.near = 2;
    shadowCam.far = 34;
    shadowCam.left = -10.5;
    shadowCam.right = 10.5;
    shadowCam.top = 8.5;
    shadowCam.bottom = -8.5;
    this.key.shadow.bias = -0.0004;
    this.key.shadow.normalBias = 0.02;
    this.key.position.set(3.5, stageY + 12, 9);
    this.key.target.position.set(0, stageY, -0.4);

    this.rimLeft.position.set(-7, stageY + 6, -8);
    this.rimLeft.target.position.set(0, stageY + 1, 1);
    this.rimRight.position.set(7, stageY + 6, -8);
    this.rimRight.target.position.set(0, stageY + 1, 1);

    this.root.add(
      this.hemi,
      this.key,
      this.key.target,
      this.rimLeft,
      this.rimLeft.target,
      this.rimRight,
      this.rimRight.target,
      this.followSpot,
      this.followSpot.target,
      this.house
    );
    for (let i = 0; i < WASH_COUNT; i++) {
      const wash = new THREE.SpotLight(0xffffff, 4, 0, 0.5, 0.9, 0);
      this.washes.push(wash);
      this.root.add(wash, wash.target);
    }

    for (let i = 0; i < BEAM_COUNT; i++) {
      this.beamOrigins.push(new THREE.Vector3());
      this.beamColors.push(new THREE.Color(0x000000));
    }

    // Unit shaft: apex at the origin, opening down -Y to radius 1 at y = -1
    const beamGeo = new THREE.CylinderGeometry(0.05, 1, 1, 20, 1, true).translate(0, -0.5, 0);
    const beamMat = new THREE.ShaderMaterial({
      vertexShader: BEAM_VERTEX_SHADER,
      fragmentShader: BEAM_FRAGMENT_SHADER,
      blending: THREE.AdditiveBlending,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.beams = this.makeInstanced(beamGeo, beamMat, BEAM_COUNT);
    this.beams.renderOrder = 3;

    const poolMat = new THREE.MeshBasicMaterial({
      map: getSoftGlowTexture(),
      blending: THREE.AdditiveBlending,
      transparent: true,
      depthWrite: false,
      fog: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    this.pools = this.makeInstanced(new THREE.PlaneGeometry(2, 2), poolMat, MOVER_COUNT);
    this.pools.renderOrder = 2;

    const headMat = new THREE.MeshStandardMaterial({ color: 0x0c0c0e, roughness: 0.55, metalness: 0.4 });
    this.heads = this.makeInstanced(new THREE.CylinderGeometry(0.15, 0.12, 0.36, 12), headMat, LENS_COUNT);
    this.hangers = this.makeInstanced(new THREE.BoxGeometry(0.07, HANGER_LENGTH, 0.07), headMat, LENS_COUNT);

    const lensGeo = new THREE.CircleGeometry(0.105, 16).rotateX(Math.PI / 2);
    this.lenses = this.makeInstanced(lensGeo, new THREE.MeshBasicMaterial({ fog: false }), LENS_COUNT);

    this.setVenue('hall');
  }

  private makeInstanced(geometry: THREE.BufferGeometry, material: THREE.Material, count: number): THREE.InstancedMesh {
    const mesh = new THREE.InstancedMesh(geometry, material, count);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    // The rig spans the whole stage and is animated every frame; a static bound is cheaper than refitting
    mesh.frustumCulled = false;
    for (let i = 0; i < count; i++) mesh.setColorAt(i, this.tmpColor.setHex(0x000000));
    mesh.instanceColor!.setUsage(THREE.DynamicDrawUsage);
    this.root.add(mesh);
    return mesh;
  }

  /** Retints and re-hangs the rig for a venue. Never adds or removes lights. */
  public setVenue(venueId: VenueId): void {
    const mood = VENUE_MOODS[venueId];
    this.mood = mood;
    this.trussY = this.stageY + getTrussClearance(venueId);
    const hangY = this.trussY - TRUSS_HALF_HEIGHT - HANGER_LENGTH;

    this.hemi.color.setHex(mood.hemiSky);
    this.hemi.groundColor.setHex(mood.hemiGround);
    this.hemi.intensity = mood.hemiIntensity;
    this.key.color.setHex(mood.keyColor);
    this.key.intensity = mood.keyIntensity;
    this.rimLeft.color.setHex(mood.rimLeft);
    this.rimRight.color.setHex(mood.rimRight);
    this.rimLeft.intensity = mood.rimIntensity;
    this.rimRight.intensity = mood.rimIntensity;
    this.followSpot.position.set(0, mood.followY, mood.followZ);
    this.house.color.setHex(mood.houseColor);
    this.house.position.set(0, this.stageY + 3.4, 6.6);

    for (let i = 0; i < MOVER_COUNT; i++) {
      this.beamOrigins[i].set(-6.25 + i * 2.5, hangY, STAGE_RIG.backZ + 0.05);
    }
    for (let i = 0; i < WASH_COUNT; i++) {
      const x = i === 0 ? -4.4 : 4.4;
      this.beamOrigins[MOVER_COUNT + i].set(x, hangY, STAGE_RIG.midZ);
      this.washes[i].position.set(x, hangY, STAGE_RIG.midZ);
    }

    // Audience blinders hang from the front truss facing the crowd
    this.tmpQuat.setFromUnitVectors(DOWN, this.tmpDir.set(0, -0.45, 0.89).normalize());
    this.tmpScale.setScalar(1);
    for (let i = 0; i < BLINDER_COUNT; i++) {
      this.tmpTarget.set(-5.4 + i * 3.6, hangY, STAGE_RIG.frontZ);
      this.writeHanger(BEAM_COUNT + i, this.tmpTarget);
      this.writeFixture(BEAM_COUNT + i, this.tmpTarget, this.tmpQuat, this.tmpDir);
    }
    for (let i = 0; i < BEAM_COUNT; i++) this.writeHanger(i, this.beamOrigins[i]);
    this.heads.instanceMatrix.needsUpdate = true;
    this.lenses.instanceMatrix.needsUpdate = true;
    this.hangers.instanceMatrix.needsUpdate = true;
  }

  private writeHanger(index: number, pivot: THREE.Vector3): void {
    this.tmpMat.makeTranslation(pivot.x, pivot.y + HANGER_LENGTH * 0.5, pivot.z);
    this.hangers.setMatrixAt(index, this.tmpMat);
  }

  private writeFixture(index: number, origin: THREE.Vector3, aim: THREE.Quaternion, dir: THREE.Vector3): void {
    this.tmpScale.setScalar(1);
    this.tmpMat.compose(origin, aim, this.tmpScale);
    this.heads.setMatrixAt(index, this.tmpMat);
    this.tmpPos.copy(origin).addScaledVector(dir, 0.185);
    this.tmpMat.compose(this.tmpPos, aim, this.tmpScale);
    this.lenses.setMatrixAt(index, this.tmpMat);
  }

  public update(
    dt: number,
    elapsed: number,
    beatPulse: number,
    hype: number,
    playerX: number,
    playerZ: number
  ): void {
    const mood = this.mood;
    const palette = mood.palette;

    // A downbeat arrives as a jump of the decaying beat envelope up to ~1.0
    if (beatPulse > this.lastBeatPulse + 0.3 && beatPulse > 0.9) {
      this.paletteStep = (this.paletteStep + 1) % palette.length;
    }
    this.lastBeatPulse = beatPulse;

    const fanTarget = THREE.MathUtils.smoothstep(hype, 0.55, 0.85);
    this.fanToCrowd += (fanTarget - this.fanToCrowd) * Math.min(1, dt * 1.5);

    this.followSpot.target.position.set(playerX, this.stageY + 1.2, playerZ);
    this.followSpot.intensity = mood.followIntensity * (1 + beatPulse * 0.12);

    const colorLerp = Math.min(1, dt * 7);
    const beamLevel = (0.5 + hype * 0.25 + beatPulse * 0.55) * mood.beamGain;
    const deckY = this.stageY + 0.012;

    for (let i = 0; i < BEAM_COUNT; i++) {
      const origin = this.beamOrigins[i];
      const isMover = i < MOVER_COUNT;
      const color = this.beamColors[i];
      color.lerp(this.tmpColor.setHex(palette[(this.paletteStep + (i >> 1)) % palette.length]), colorLerp);

      let spread: number;
      let hitsDeck = true;
      if (isMover) {
        const phase = i * 1.3;
        this.tmpTarget.set(
          origin.x * 0.62 + Math.sin(elapsed * 0.55 + phase) * 2.1,
          deckY,
          1.3 + Math.cos(elapsed * 0.4 + phase * 0.7) * 2.3
        );
        // At high hype every second head swings out over the audience
        if ((i & 1) === 1 && this.fanToCrowd > 0.001) {
          this.tmpPos.set(origin.x * 1.5 + Math.sin(elapsed * 0.8 + phase) * 3.0, 2.2, 11.5);
          this.tmpTarget.lerp(this.tmpPos, this.fanToCrowd);
          hitsDeck = this.fanToCrowd < 0.05;
        }
        spread = 0.085;
      } else {
        const side = i === MOVER_COUNT ? -1 : 1;
        this.tmpTarget.set(
          side * (2.3 + Math.sin(elapsed * 0.35 + side) * 1.1),
          deckY,
          1.0 + Math.cos(elapsed * 0.3 + side * 2.0) * 1.2
        );
        const wash = this.washes[i - MOVER_COUNT];
        wash.target.position.copy(this.tmpTarget);
        wash.color.copy(color);
        wash.intensity = mood.washIntensity * (0.7 + beatPulse * 0.5);
        spread = 0.3;
      }

      this.tmpDir.copy(this.tmpTarget).sub(origin);
      const length = this.tmpDir.length();
      this.tmpDir.multiplyScalar(1 / length);
      this.tmpQuat.setFromUnitVectors(DOWN, this.tmpDir);

      const endRadius = length * spread;
      this.tmpScale.set(endRadius, length, endRadius);
      this.tmpMat.compose(origin, this.tmpQuat, this.tmpScale);
      this.beams.setMatrixAt(i, this.tmpMat);
      this.beams.setColorAt(i, this.tmpColor.copy(color).multiplyScalar(beamLevel * (isMover ? 0.42 : 0.16)));

      this.writeFixture(i, origin, this.tmpQuat, this.tmpDir);
      this.lenses.setColorAt(i, this.tmpColor.copy(color).multiplyScalar(1.6 + beatPulse * 2.4));

      if (isMover) {
        // Floor pool where the shaft lands; collapsed while the head points at the crowd
        const poolRadius = hitsDeck ? endRadius * 1.9 : 0;
        this.tmpScale.set(poolRadius, poolRadius, 1);
        this.tmpMat.compose(this.tmpTarget, this.flatQuat, this.tmpScale);
        this.pools.setMatrixAt(i, this.tmpMat);
        this.pools.setColorAt(i, this.tmpColor.copy(color).multiplyScalar(beamLevel * 0.55));
      }
    }

    const blinderLevel = 0.25 + beatPulse * beatPulse * (1.5 + hype * 3.5);
    this.tmpColor.setHex(0xffd9a8).multiplyScalar(blinderLevel);
    for (let i = 0; i < BLINDER_COUNT; i++) {
      this.lenses.setColorAt(BEAM_COUNT + i, this.tmpColor);
    }
    this.house.intensity = mood.houseIntensity * (0.55 + hype * 0.35 + beatPulse * 0.9);

    this.beams.instanceMatrix.needsUpdate = true;
    this.beams.instanceColor!.needsUpdate = true;
    this.pools.instanceMatrix.needsUpdate = true;
    this.pools.instanceColor!.needsUpdate = true;
    this.heads.instanceMatrix.needsUpdate = true;
    this.lenses.instanceMatrix.needsUpdate = true;
    this.lenses.instanceColor!.needsUpdate = true;
  }
}
