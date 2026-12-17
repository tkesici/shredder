import * as THREE from 'three';

/**
 * Articulated 3D rock guitarist rig with an electric guitar, glowing strings,
 * walk cycle, strum animation, and rockstar jump pose.
 */
export class GuitaristRig {
  public readonly root = new THREE.Group();
  private readonly bodyPivot = new THREE.Group();
  private readonly headGroup = new THREE.Group();
  private readonly leftArmPivot = new THREE.Group();
  private readonly rightArmPivot = new THREE.Group();
  private readonly leftLegPivot = new THREE.Group();
  private readonly rightLegPivot = new THREE.Group();
  private readonly guitarGroup = new THREE.Group();
  private readonly guitarBodyMat: THREE.MeshStandardMaterial;
  private readonly accentMat: THREE.MeshStandardMaterial;
  private readonly stringMeshes: THREE.Mesh[] = [];
  private readonly stringTimers = [0, 0, 0, 0, 0, 0];
  private readonly shadowBlob: THREE.Mesh;

  private walkPhase = 0;
  private strumEnergy = 0;
  private strumDir = 1;
  private jumpVelocity = 0;
  private jumpHeight = 0;
  private rockPoseTimer = 0;

  constructor() {
    // Ground contact shadow
    const shadowGeo = new THREE.CircleGeometry(0.62, 24);
    const shadowMat = new THREE.MeshBasicMaterial({
      color: 0x000000,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    });
    this.shadowBlob = new THREE.Mesh(shadowGeo, shadowMat);
    this.shadowBlob.rotation.x = -Math.PI / 2;
    this.shadowBlob.position.y = 0.02;
    this.root.add(this.shadowBlob);

    this.root.add(this.bodyPivot);

    const skinMat = new THREE.MeshStandardMaterial({ color: 0xf1c29b, roughness: 0.65 });
    const jacketMat = new THREE.MeshStandardMaterial({ color: 0x181c28, roughness: 0.48, metalness: 0.25 });
    const pantsMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.78 });
    const bootMat = new THREE.MeshStandardMaterial({ color: 0x090b10, roughness: 0.35, metalness: 0.4 });
    const hairMat = new THREE.MeshStandardMaterial({ color: 0x141418, roughness: 0.55 });
    const shadesMat = new THREE.MeshStandardMaterial({
      color: 0x050509,
      roughness: 0.15,
      metalness: 0.85,
      emissive: 0x111827,
      emissiveIntensity: 0.4,
    });

    this.accentMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.85,
      roughness: 0.3,
    });

    this.guitarBodyMat = new THREE.MeshStandardMaterial({
      color: 0xe11d48,
      roughness: 0.2,
      metalness: 0.55,
      emissive: 0x4c0519,
      emissiveIntensity: 0.35,
    });

    // Legs
    const buildLeg = (xOffset: number): THREE.Group => {
      const pivot = new THREE.Group();
      pivot.position.set(xOffset, 0.86, 0);

      const thigh = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.72, 0.24), pantsMat);
      thigh.position.y = -0.36;
      thigh.castShadow = true;
      pivot.add(thigh);

      const boot = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.22, 0.34), bootMat);
      boot.position.set(0, -0.75, 0.05);
      boot.castShadow = true;
      pivot.add(boot);

      const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.04, 0.2), this.accentMat);
      buckle.position.set(0, -0.66, 0.02);
      pivot.add(buckle);

      return pivot;
    };

    this.leftLegPivot = buildLeg(-0.17);
    this.rightLegPivot = buildLeg(0.17);
    this.bodyPivot.add(this.leftLegPivot, this.rightLegPivot);

    // Torso
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.76, 0.32), jacketMat);
    torso.position.y = 1.24;
    torso.castShadow = true;
    this.bodyPivot.add(torso);

    // Glowing jacket lapels / rock vest stripes
    const lapelL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.62, 0.34), this.accentMat);
    lapelL.position.set(-0.16, 1.27, 0);
    const lapelR = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.62, 0.34), this.accentMat);
    lapelR.position.set(0.16, 1.27, 0);
    this.bodyPivot.add(lapelL, lapelR);

    // Guitar strap across chest
    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.88, 0.36), new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.7 }));
    strap.position.set(-0.04, 1.26, 0.01);
    strap.rotation.z = -0.48;
    this.bodyPivot.add(strap);

    // Head + Rock Hair + Shades
    this.headGroup.position.set(0, 1.72, 0);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.38, 0.34), skinMat);
    head.position.y = 0.17;
    head.castShadow = true;
    this.headGroup.add(head);

    const shades = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.1, 0.06), shadesMat);
    shades.position.set(0, 0.2, 0.17);
    this.headGroup.add(shades);

    // Spiky rockstar hair
    const hairBase = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.16, 0.38), hairMat);
    hairBase.position.set(0, 0.37, -0.02);
    this.headGroup.add(hairBase);

    for (let i = -2; i <= 2; i++) {
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.22, 5), hairMat);
      spike.position.set(i * 0.075, 0.48, (i % 2) * 0.04 - 0.02);
      spike.rotation.z = -i * 0.16;
      spike.rotation.x = -0.15;
      this.headGroup.add(spike);
    }

    const headband = new THREE.Mesh(new THREE.BoxGeometry(0.39, 0.055, 0.37), this.accentMat);
    headband.position.set(0, 0.31, 0);
    this.headGroup.add(headband);
    this.bodyPivot.add(this.headGroup);

    // Left Arm (fretting hand reaching toward guitar neck)
    this.leftArmPivot.position.set(-0.37, 1.54, 0.04);
    const lUpper = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.54, 0.17), jacketMat);
    lUpper.position.y = -0.24;
    lUpper.castShadow = true;
    const lHand = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.15, 0.15), skinMat);
    lHand.position.y = -0.54;
    this.leftArmPivot.add(lUpper, lHand);
    this.leftArmPivot.rotation.set(-0.85, 0.25, -0.35);
    this.bodyPivot.add(this.leftArmPivot);

    // Right Arm (strumming arm)
    this.rightArmPivot.position.set(0.37, 1.54, 0.04);
    const rUpper = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.54, 0.17), jacketMat);
    rUpper.position.y = -0.24;
    rUpper.castShadow = true;
    const rHand = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.15, 0.15), skinMat);
    rHand.position.y = -0.54;
    this.rightArmPivot.add(rUpper, rHand);
    this.rightArmPivot.rotation.set(-0.92, -0.45, 0.32);
    this.bodyPivot.add(this.rightArmPivot);

    // Detailed 3D Electric Guitar
    this.buildGuitar();
    this.bodyPivot.add(this.guitarGroup);
  }

  private buildGuitar(): void {
    this.guitarGroup.position.set(0.02, 1.12, 0.25);
    this.guitarGroup.rotation.set(0.08, 0.04, 0.34);

    // Lower & upper cutaway body
    const lowerBody = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.36, 0.08), this.guitarBodyMat);
    lowerBody.position.set(0.16, -0.05, 0);
    lowerBody.castShadow = true;

    const upperHorn = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.16, 0.08), this.guitarBodyMat);
    upperHorn.position.set(0.04, 0.14, 0);
    const lowerHorn = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.14, 0.08), this.guitarBodyMat);
    lowerHorn.position.set(0.26, 0.12, 0);

    const pickguard = new THREE.Mesh(
      new THREE.BoxGeometry(0.34, 0.24, 0.02),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35 })
    );
    pickguard.position.set(0.14, -0.04, 0.045);

    const chromeMat = new THREE.MeshStandardMaterial({ color: 0xd4d4d8, metalness: 0.88, roughness: 0.2 });
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.16, 0.03), chromeMat);
    bridge.position.set(0.28, -0.05, 0.05);

    const pickup1 = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.14, 0.03), chromeMat);
    pickup1.position.set(0.18, -0.05, 0.055);
    const pickup2 = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.14, 0.03), chromeMat);
    pickup2.position.set(0.05, -0.05, 0.055);

    // Neck & Fretboard (extending toward guitarist's left)
    const neckMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.55 });
    const neck = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.1, 0.05), neckMat);
    neck.position.set(-0.46, 0.0, 0.015);
    neck.castShadow = true;

    const fretboard = new THREE.Mesh(
      new THREE.BoxGeometry(0.84, 0.095, 0.015),
      new THREE.MeshStandardMaterial({ color: 0x1c1917, roughness: 0.6 })
    );
    fretboard.position.set(-0.46, 0.0, 0.045);

    // Headstock
    const headstock = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.13, 0.045), this.guitarBodyMat);
    headstock.position.set(-0.98, 0.02, 0.015);
    headstock.rotation.z = 0.12;

    this.guitarGroup.add(
      lowerBody,
      upperHorn,
      lowerHorn,
      pickguard,
      bridge,
      pickup1,
      pickup2,
      neck,
      fretboard,
      headstock
    );

    // 6 Glowing Visual Strings
    for (let i = 0; i < 6; i++) {
      const sMat = new THREE.MeshBasicMaterial({ color: 0xe2e8f0 });
      const sMesh = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.008, 0.008), sMat);
      const yOffset = -0.038 + i * 0.015;
      sMesh.position.set(-0.28, yOffset, 0.06);
      this.stringMeshes.push(sMesh);
      this.guitarGroup.add(sMesh);
    }
  }

  public setThemeColor(hex: string): void {
    const col = new THREE.Color(hex);
    this.guitarBodyMat.color.copy(col);
    this.guitarBodyMat.emissive.copy(col).multiplyScalar(0.32);
    this.accentMat.color.copy(col);
    this.accentMat.emissive.copy(col);
  }

  public triggerStrum(direction: 'down' | 'up' = 'down'): void {
    this.strumEnergy = 1.0;
    this.strumDir = direction === 'down' ? 1 : -1;
    for (let i = 0; i < 6; i++) {
      this.stringTimers[i] = 0.35;
    }
  }

  public triggerStringPluck(stringIdx: number): void {
    this.strumEnergy = Math.max(this.strumEnergy, 0.65);
    if (stringIdx >= 0 && stringIdx < 6) {
      this.stringTimers[stringIdx] = 0.4;
    }
  }

  public triggerRockJump(): boolean {
    if (this.jumpHeight > 0.05) return false;
    this.jumpVelocity = 6.8;
    this.rockPoseTimer = 0.85;
    this.triggerStrum('down');
    return true;
  }

  public update(dt: number, moveSpeedRatio: number, beatPulse: number, hype: number): void {
    // Jump physics
    if (this.jumpHeight > 0 || this.jumpVelocity > 0) {
      this.jumpHeight += this.jumpVelocity * dt;
      this.jumpVelocity -= 18.5 * dt;
      if (this.jumpHeight <= 0) {
        this.jumpHeight = 0;
        this.jumpVelocity = 0;
      }
    }

    if (this.rockPoseTimer > 0) {
      this.rockPoseTimer = Math.max(0, this.rockPoseTimer - dt);
    }

    // Walk / Idle leg & torso animation
    if (moveSpeedRatio > 0.05) {
      this.walkPhase += dt * (7.5 + moveSpeedRatio * 5.0);
    } else {
      this.walkPhase += dt * (2.6 + hype * 2.5);
    }

    const stride = moveSpeedRatio > 0.05 ? Math.sin(this.walkPhase) * 0.58 * moveSpeedRatio : 0;
    this.leftLegPivot.rotation.x = stride;
    this.rightLegPivot.rotation.x = -stride;

    const bounceY =
      this.jumpHeight +
      (moveSpeedRatio > 0.05 ? Math.abs(Math.sin(this.walkPhase)) * 0.07 : beatPulse * 0.06);
    this.bodyPivot.position.y = bounceY;

    // Shadow shrinks gently during jump
    const shadowScale = Math.max(0.45, 1 - this.jumpHeight * 0.35);
    this.shadowBlob.scale.setScalar(shadowScale);
    (this.shadowBlob.material as THREE.MeshBasicMaterial).opacity = 0.45 * shadowScale;

    // Headbang & Rock attitude
    this.strumEnergy = Math.max(0, this.strumEnergy - dt * 3.4);
    const headBob =
      beatPulse * 0.14 + this.strumEnergy * 0.22 + (this.rockPoseTimer > 0 ? 0.25 : 0);
    this.headGroup.rotation.x = headBob;
    this.headGroup.rotation.z = Math.sin(this.walkPhase * 0.5) * 0.06;

    // Body lean during rock jump or heavy strumming
    this.bodyPivot.rotation.x = this.rockPoseTimer > 0 ? -0.18 : this.strumEnergy * 0.08;

    // Right arm strums across guitar strings
    const strumSwing = Math.sin((1 - this.strumEnergy) * Math.PI * 2) * this.strumEnergy * 0.55 * this.strumDir;
    this.rightArmPivot.rotation.x = -0.95 + strumSwing;
    this.rightArmPivot.rotation.z = 0.32 + this.strumEnergy * 0.24;

    // Left arm slides slightly up & down the fretboard
    this.leftArmPivot.rotation.x = -0.82 - this.strumEnergy * 0.15;
    this.leftArmPivot.rotation.y = 0.22 + Math.sin(this.walkPhase * 0.7) * 0.08;

    // Guitar tilt on rock jump or strums
    this.guitarGroup.rotation.z = 0.34 + this.strumEnergy * 0.14 + (this.rockPoseTimer > 0 ? 0.35 : 0);

    // String glow feedback
    for (let i = 0; i < 6; i++) {
      this.stringTimers[i] = Math.max(0, this.stringTimers[i] - dt);
      const t = this.stringTimers[i];
      const mat = this.stringMeshes[i].material as THREE.MeshBasicMaterial;
      if (t > 0) {
        mat.color.setHex(0xfef08a);
        this.stringMeshes[i].scale.y = 1 + t * 3.5;
      } else {
        mat.color.setHex(0xcbd5e1);
        this.stringMeshes[i].scale.y = 1;
      }
    }
  }
}
