import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { SSAOPass } from 'three/examples/jsm/postprocessing/SSAOPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';

/**
 * Photorealistic Concert Rendering Pipeline:
 * - Real Poly Haven Music Hall HDRI environment map via PMREM
 * - Soft PCF shadows + ACES Filmic tone mapping
 * - Optimized SSAO for crisp contact occlusion at 60fps
 * - Subtle highlight-only bloom for incandescent stage fixtures
 */
export class ConcertRenderer {
  public readonly renderer: THREE.WebGLRenderer;
  public readonly composer: EffectComposer;
  private readonly ssaoPass: SSAOPass;
  private readonly bloomPass: UnrealBloomPass;
  private readonly envRT: THREE.WebGLRenderTarget;

  constructor(
    container: HTMLElement,
    scene: THREE.Scene,
    camera: THREE.PerspectiveCamera,
    envTexture: THREE.Texture
  ) {
    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.88;
    container.appendChild(this.renderer.domElement);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    pmrem.compileEquirectangularShader();
    this.envRT = pmrem.fromEquirectangular(envTexture);
    scene.environment = this.envRT.texture;
    scene.environmentIntensity = 0.52;
    envTexture.dispose();
    pmrem.dispose();

    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(scene, camera));

    this.ssaoPass = new SSAOPass(
      scene,
      camera,
      Math.max(320, Math.floor(width * 0.7)),
      Math.max(240, Math.floor(height * 0.7)),
      12
    );
    this.ssaoPass.kernelRadius = 0.2;
    this.ssaoPass.minDistance = 0.008;
    this.ssaoPass.maxDistance = 0.05;
    this.composer.addPass(this.ssaoPass);

    // Strictly highlight-only bloom above 1.05 so white pickguards & maple necks stay crisp
    this.bloomPass = new UnrealBloomPass(new THREE.Vector2(width, height), 0.14, 0.3, 1.05);
    this.composer.addPass(this.bloomPass);

    this.composer.addPass(new OutputPass());
  }

  public getDomElement(): HTMLCanvasElement {
    return this.renderer.domElement;
  }

  public resize(width: number, height: number): void {
    this.renderer.setSize(width, height);
    this.composer.setSize(width, height);
    this.ssaoPass.setSize(Math.max(320, Math.floor(width * 0.7)), Math.max(240, Math.floor(height * 0.7)));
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
