import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { SSAOPass } from 'three/examples/jsm/postprocessing/SSAOPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';

/**
 * Core 3D PBR Rendering Engine:
 * - High-contrast procedural Concert Arena HDRI reflections (PMREM)
 * - 2048x2048 Soft Shadow Maps + ACES Filmic Tone Mapping
 * - Screen-Space Ambient Occlusion (SSAOPass) for crisp 3D corners & contact shadows
 * - Tight Highlight Bloom (UnrealBloomPass) + OutputPass
 */
export class ConcertRenderer {
  public readonly renderer: THREE.WebGLRenderer;
  public readonly composer: EffectComposer;
  private readonly ssaoPass: SSAOPass;
  private readonly bloomPass: UnrealBloomPass;
  private readonly envRT: THREE.WebGLRenderTarget;

  constructor(container: HTMLElement, scene: THREE.Scene, camera: THREE.PerspectiveCamera) {
    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    container.appendChild(this.renderer.domElement);

    // Custom Concert Arena Equirectangular Reflection Map -> PMREM
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    pmrem.compileEquirectangularShader();
    const equirect = this.createConcertEnvTexture();
    this.envRT = pmrem.fromEquirectangular(equirect);
    scene.environment = this.envRT.texture;
    scene.environmentIntensity = 0.72;
    equirect.dispose();
    pmrem.dispose();

    // Post-Processing Stack: Beauty -> SSAO Contact Corners -> Tight Bloom -> ACES Output
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(scene, camera));

    this.ssaoPass = new SSAOPass(scene, camera, width, height, 16);
    this.ssaoPass.kernelRadius = 0.26;
    this.ssaoPass.minDistance = 0.008;
    this.ssaoPass.maxDistance = 0.055;
    this.composer.addPass(this.ssaoPass);

    this.bloomPass = new UnrealBloomPass(new THREE.Vector2(width, height), 0.26, 0.36, 0.9);
    this.composer.addPass(this.bloomPass);

    this.composer.addPass(new OutputPass());
  }

  private createConcertEnvTexture(): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 256;
    const ctx = c.getContext('2d')!;

    // Dark arena dome to deep slate floor bounce
    const bg = ctx.createLinearGradient(0, 0, 0, 256);
    bg.addColorStop(0.0, '#070a14');
    bg.addColorStop(0.45, '#101626');
    bg.addColorStop(0.55, '#090b12');
    bg.addColorStop(1.0, '#040508');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 512, 256);

    // Overhead stage truss softboxes & spotlights for crisp metallic speculars
    const lights: Array<[number, number, number, string]> = [
      [120, 56, 36, 'rgba(180, 220, 255, 0.9)'],
      [256, 48, 44, 'rgba(255, 228, 185, 0.95)'],
      [392, 56, 36, 'rgba(165, 195, 255, 0.9)'],
      [64, 108, 28, 'rgba(56, 189, 248, 0.55)'],
      [448, 108, 28, 'rgba(245, 158, 11, 0.55)'],
      [256, 126, 60, 'rgba(120, 145, 200, 0.35)'],
    ];
    for (const [lx, ly, r, col] of lights) {
      const g = ctx.createRadialGradient(lx, ly, 2, lx, ly, r);
      g.addColorStop(0, col);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(lx - r, ly - r, r * 2, r * 2);
    }

    const tex = new THREE.CanvasTexture(c);
    tex.mapping = THREE.EquirectangularReflectionMapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  public getDomElement(): HTMLCanvasElement {
    return this.renderer.domElement;
  }

  public resize(width: number, height: number): void {
    this.renderer.setSize(width, height);
    this.composer.setSize(width, height);
    this.ssaoPass.setSize(width, height);
    this.bloomPass.resolution.set(width, height);
  }

  public render(): void {
    this.composer.render();
  }

  public dispose(): void {
    this.envRT.dispose();
    this.composer.dispose();
    this.renderer.dispose();
  }
}
