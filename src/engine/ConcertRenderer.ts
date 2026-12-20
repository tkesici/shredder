import * as THREE from 'three';

/**
 * High-FPS Single-Context PBR Rendering Engine:
 * - Hardware MSAA + ACES Filmic Tone Mapping + 1024px Soft PCF Shadows
 * - Pre-compiled Poly Haven equirectangular PMREM HDRI reflections for instant 0ms venue switches
 * - Upfront GPU texture upload (initTexture) & dual-direction shader warmup before stage reveal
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
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.35));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.92;
    container.appendChild(this.renderer.domElement);

    this.setEnvironmentTexture(envTexture);
  }

  public precompileEnvironments(textures: Iterable<THREE.Texture>): void {
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    pmrem.compileEquirectangularShader();
    for (const tex of textures) {
      if (!this.envRTCache.has(tex)) {
        this.envRTCache.set(tex, pmrem.fromEquirectangular(tex));
      }
    }
    pmrem.dispose();
  }

  public getEnvironmentMap(envTexture: THREE.Texture): THREE.Texture {
    let rt = this.envRTCache.get(envTexture);
    if (!rt) {
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      pmrem.compileEquirectangularShader();
      rt = pmrem.fromEquirectangular(envTexture);
      pmrem.dispose();
      this.envRTCache.set(envTexture, rt);
    }
    return rt.texture;
  }

  public setEnvironmentTexture(envTexture: THREE.Texture, intensity = 0.58): void {
    this.scene.environment = this.getEnvironmentMap(envTexture);
    this.scene.environmentIntensity = intensity;
  }

  /**
   * Forces WebGL upload of every scene texture and compiles + draws both stage-facing
   * and crowd-facing views during the loading bar so turning the camera never stutters.
   */
  public warmupScene(
    camera: THREE.PerspectiveCamera,
    stageViewPos: THREE.Vector3,
    stageViewTarget: THREE.Vector3,
    crowdViewPos: THREE.Vector3,
    crowdViewTarget: THREE.Vector3,
    extraScenes: Array<{ scene: THREE.Scene; camera: THREE.Camera }> = []
  ): void {
    const uploaded = new Set<THREE.Texture>();
    const uploadTex = (t: unknown): void => {
      const tex = t as THREE.Texture | null | undefined;
      if (tex && tex.isTexture && !uploaded.has(tex)) {
        uploaded.add(tex);
        this.renderer.initTexture(tex);
      }
    };

    const scanScene = (root: THREE.Object3D): void => {
      root.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (!mesh.isMesh || !mesh.material) return;
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        for (const m of mats) {
          const rec = m as unknown as Record<string, unknown>;
          uploadTex(rec.map);
          uploadTex(rec.normalMap);
          uploadTex(rec.roughnessMap);
          uploadTex(rec.metalnessMap);
          uploadTex(rec.emissiveMap);
          uploadTex(rec.aoMap);
        }
      });
    };

    if (this.scene.environment) uploadTex(this.scene.environment);
    for (const rt of this.envRTCache.values()) uploadTex(rt.texture);
    scanScene(this.scene);
    for (const ex of extraScenes) scanScene(ex.scene);

    const savedPos = camera.position.clone();
    const savedQuat = camera.quaternion.clone();

    this.renderer.compile(this.scene, camera);
    for (const ex of extraScenes) {
      this.renderer.compile(ex.scene, ex.camera);
    }

    camera.position.copy(stageViewPos);
    camera.lookAt(stageViewTarget);
    camera.updateMatrixWorld(true);
    this.renderer.render(this.scene, camera);

    camera.position.copy(crowdViewPos);
    camera.lookAt(crowdViewTarget);
    camera.updateMatrixWorld(true);
    this.renderer.render(this.scene, camera);

    camera.position.copy(savedPos);
    camera.quaternion.copy(savedQuat);
    camera.updateMatrixWorld(true);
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
