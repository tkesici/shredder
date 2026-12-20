import * as THREE from 'three';

/**
 * High-FPS Single-Pass PBR Rendering Engine:
 * - Hardware MSAA + ACES Filmic Tone Mapping + 1024px Soft PCF Shadows
 * - Poly Haven equirectangular PMREM HDRI reflections with dynamic venue swapping
 * - Eliminates heavy multi-pass SSAO/Bloom overhead for locked 60+ FPS performance
 */
export class ConcertRenderer {
  public readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly envRTCache = new Map<THREE.Texture, THREE.WebGLRenderTarget>();

  constructor(
    container: HTMLElement,
    scene: THREE.Scene,
    envTexture: THREE.Texture
  ) {
    this.scene = scene;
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
    this.renderer.toneMappingExposure = 0.9;
    container.appendChild(this.renderer.domElement);

    this.setEnvironmentTexture(envTexture);
  }

  public setEnvironmentTexture(envTexture: THREE.Texture, intensity = 0.56): void {
    let rt = this.envRTCache.get(envTexture);
    if (!rt) {
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      pmrem.compileEquirectangularShader();
      rt = pmrem.fromEquirectangular(envTexture);
      pmrem.dispose();
      this.envRTCache.set(envTexture, rt);
    }
    this.scene.environment = rt.texture;
    this.scene.environmentIntensity = intensity;
  }

  public getDomElement(): HTMLCanvasElement {
    return this.renderer.domElement;
  }

  public resize(width: number, height: number): void {
    this.renderer.setSize(width, height);
  }

  public render(camera: THREE.Camera): void {
    this.renderer.render(this.scene, camera);
  }

  public compile(camera: THREE.Camera): void {
    this.renderer.compile(this.scene, camera);
  }

  public dispose(): void {
    for (const rt of this.envRTCache.values()) rt.dispose();
    this.envRTCache.clear();
    this.renderer.dispose();
  }
}
