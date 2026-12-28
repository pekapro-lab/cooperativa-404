import * as THREE from 'three';
import { PLAZA_LIMIT } from './world';
import type { CircleCollider, InputState } from './types';

interface TrailDot {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
}

export class PrototipoCar {
  public readonly root = new THREE.Group();
  public readonly bodyTilt = new THREE.Group();

  public x = 0;
  public z = 34;
  public heading = Math.PI; // Facing -Z (towards central P)
  public speed = 0;
  public beastMode = false;
  public isDrifting = false;

  private readonly scene: THREE.Scene;
  private readonly wheels: THREE.Mesh[] = [];
  private readonly underglowMat: THREE.MeshBasicMaterial;
  private readonly kyraTail: THREE.Mesh;
  private readonly kyraEyeMat: THREE.MeshStandardMaterial;
  private readonly kyraHarnessMat: THREE.MeshStandardMaterial;
  private readonly turboFlames: THREE.Mesh[] = [];
  private readonly trails: TrailDot[] = [];
  private readonly trailGeo = new THREE.BoxGeometry(0.28, 0.05, 0.55);

  private lateralSlide = 0;
  private boostTimer = 0;
  private driftCharge = 0;
  private trailAccum = 0;
  private rollAngle = 0;
  private pitchAngle = 0;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    this.root.add(this.bodyTilt);
    scene.add(this.root);

    // Materials — Sleek dark metallic body + azul neón stripes (NO rear spoiler!)
    const bodyMat = new THREE.MeshStandardMaterial({
      color: 0x0e172c,
      metalness: 0.78,
      roughness: 0.22
    });
    const neonBlueMat = new THREE.MeshStandardMaterial({
      color: 0x00d4ff,
      emissive: 0x00b8ff,
      emissiveIntensity: 2.1
    });
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0x16325c,
      transparent: true,
      opacity: 0.42,
      roughness: 0.1,
      metalness: 0.8
    });
    const headlightMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xbef6ff,
      emissiveIntensity: 2.6
    });
    const tailLightMat = new THREE.MeshStandardMaterial({
      color: 0xff2b6a,
      emissive: 0xff1e56,
      emissiveIntensity: 2.2
    });

    // Low-slung main chassis
    const lowerBody = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.52, 4.35), bodyMat);
    lowerBody.position.set(0, 0.5, 0);
    this.bodyTilt.add(lowerBody);

    // Aerodynamic sloped front hood
    const hood = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.34, 1.75), bodyMat);
    hood.position.set(0, 0.72, 1.15);
    hood.rotation.x = 0.14;
    this.bodyTilt.add(hood);

    // Smooth fastback rear deck (explicitly NO rear spoiler per Copi!)
    const rearDeck = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.36, 1.55), bodyMat);
    rearDeck.position.set(0, 0.76, -1.2);
    rearDeck.rotation.x = -0.11;
    this.bodyTilt.add(rearDeck);

    // Open-style curved windshield / cockpit surround so Kyra is clearly visible
    const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.64, 0.52, 0.12), glassMat);
    windshield.position.set(0, 1.02, 0.58);
    windshield.rotation.x = -0.58;
    this.bodyTilt.add(windshield);

    // Cockpit interior dark floor
    const cockpit = new THREE.Mesh(
      new THREE.BoxGeometry(1.56, 0.25, 1.3),
      new THREE.MeshStandardMaterial({ color: 0x090d1a, roughness: 0.8 })
    );
    cockpit.position.set(0, 0.72, -0.05);
    this.bodyTilt.add(cockpit);

    // Neon blue trim stripes (hood, side skirts, rear diffuser)
    for (const sx of [-1.04, 1.04]) {
      const sideStripe = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.1, 3.85), neonBlueMat);
      sideStripe.position.set(sx, 0.44, 0);
      this.bodyTilt.add(sideStripe);
    }
    const hoodStripeL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.05, 1.55), neonBlueMat);
    hoodStripeL.position.set(-0.46, 0.91, 1.12);
    hoodStripeL.rotation.x = 0.14;
    this.bodyTilt.add(hoodStripeL);

    const hoodStripeR = hoodStripeL.clone();
    hoodStripeR.position.x = 0.46;
    this.bodyTilt.add(hoodStripeR);

    const rearNeon = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.08, 0.08), neonBlueMat);
    rearNeon.position.set(0, 0.36, -2.18);
    this.bodyTilt.add(rearNeon);

    // Headlights + subtle beam glow
    for (const hx of [-0.68, 0.68]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 0.12), headlightMat);
      hl.position.set(hx, 0.62, 2.16);
      this.bodyTilt.add(hl);

      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.14, 0.1), tailLightMat);
      tl.position.set(hx, 0.65, -2.18);
      this.bodyTilt.add(tl);
    }

    const headSpot = new THREE.PointLight(0x88eeff, 7, 15, 1.6);
    headSpot.position.set(0, 0.9, 3.2);
    this.bodyTilt.add(headSpot);

    // Underglow plane
    this.underglowMat = new THREE.MeshBasicMaterial({
      color: 0x00d4ff,
      transparent: true,
      opacity: 0.36,
      side: THREE.DoubleSide
    });
    const underglow = new THREE.Mesh(new THREE.PlaneGeometry(2.5, 4.7), this.underglowMat);
    underglow.rotation.x = -Math.PI / 2;
    underglow.position.y = 0.06;
    this.bodyTilt.add(underglow);

    // Turbo flames (visible in Modo Bestia or boost)
    const flameMat = new THREE.MeshBasicMaterial({
      color: 0xff9900,
      transparent: true,
      opacity: 0.85
    });
    for (const fx of [-0.42, 0.42]) {
      const flame = new THREE.Mesh(new THREE.ConeGeometry(0.18, 1.25, 8), flameMat);
      flame.rotation.x = -Math.PI / 2;
      flame.position.set(fx, 0.44, -2.75);
      flame.visible = false;
      this.bodyTilt.add(flame);
      this.turboFlames.push(flame);
    }

    // 4 rotating wheels with neon blue rims
    const tireMat = new THREE.MeshStandardMaterial({ color: 0x0c0e14, roughness: 0.85 });
    const rimMat = new THREE.MeshStandardMaterial({
      color: 0x00d4ff,
      emissive: 0x2979ff,
      emissiveIntensity: 1.8
    });
    const wheelPositions = [
      [-1.02, 0.38, 1.32],
      [1.02, 0.38, 1.32],
      [-1.02, 0.38, -1.32],
      [1.02, 0.38, -1.32]
    ];
    for (const [wx, wy, wz] of wheelPositions) {
      const wGroup = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.32, 16), tireMat);
      wGroup.rotation.z = Math.PI / 2;
      wGroup.position.set(wx, wy, wz);
      const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.34, 12), rimMat);
      wGroup.add(rim);
      this.bodyTilt.add(wGroup);
      this.wheels.push(wGroup);
    }

    // KYRA CO-PILOT — glossy black fox-dog silhouette in the passenger seat
    const kyraGroup = new THREE.Group();
    kyraGroup.position.set(-0.36, 0.88, -0.04); // Right passenger side when looking forward (+Z)
    this.bodyTilt.add(kyraGroup);

    const furMat = new THREE.MeshStandardMaterial({
      color: 0x090a0f,
      roughness: 0.38,
      metalness: 0.15
    });
    this.kyraEyeMat = new THREE.MeshStandardMaterial({
      color: 0xffbb22,
      emissive: 0xff9900,
      emissiveIntensity: 2.2
    });
    this.kyraHarnessMat = new THREE.MeshStandardMaterial({
      color: 0xff2bd6,
      emissive: 0xff2bd6,
      emissiveIntensity: 1.9
    });

    const kBody = new THREE.Mesh(new THREE.SphereGeometry(0.26, 12, 10), furMat);
    kBody.scale.set(0.95, 1.15, 1.1);
    kyraGroup.add(kBody);

    // Neon harness collar
    const harness = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.04, 8, 18), this.kyraHarnessMat);
    harness.rotation.x = Math.PI / 2;
    harness.position.y = 0.15;
    kyraGroup.add(harness);

    // Head & fox muzzle
    const kHead = new THREE.Mesh(new THREE.SphereGeometry(0.21, 12, 10), furMat);
    kHead.position.set(0, 0.34, 0.06);
    kyraGroup.add(kHead);

    const kSnout = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.28, 8), furMat);
    kSnout.rotation.x = Math.PI / 2;
    kSnout.position.set(0, 0.31, 0.26);
    kyraGroup.add(kSnout);

    // Pointed fox ears
    for (const ex of [-0.12, 0.12]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.24, 6), furMat);
      ear.position.set(ex, 0.56, 0.02);
      ear.rotation.z = ex < 0 ? 0.18 : -0.18;
      kyraGroup.add(ear);

      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 8), this.kyraEyeMat);
      eye.position.set(ex * 0.72, 0.38, 0.23);
      kyraGroup.add(eye);
    }

    // Curled fluffy black tail
    this.kyraTail = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.48, 8), furMat);
    this.kyraTail.position.set(0, 0.2, -0.3);
    this.kyraTail.rotation.x = -0.75;
    kyraGroup.add(this.kyraTail);

    this.resetPosition();
  }

  public resetPosition(): void {
    this.x = 0;
    this.z = 35;
    this.heading = Math.PI; // Facing central P at (0,0)
    this.speed = 0;
    this.lateralSlide = 0;
    this.boostTimer = 0;
    this.driftCharge = 0;
    this.isDrifting = false;
    this.syncTransform();
  }

  public setBeastMode(enabled: boolean): void {
    this.beastMode = enabled;
    if (enabled) {
      this.underglowMat.color.setHex(0xff9900);
      this.underglowMat.opacity = 0.58;
      this.kyraEyeMat.emissive.setHex(0xffdd00);
      this.kyraEyeMat.emissiveIntensity = 3.8;
      this.kyraHarnessMat.color.setHex(0xffb800);
      this.kyraHarnessMat.emissive.setHex(0xffaa00);
      this.kyraHarnessMat.emissiveIntensity = 3.2;
    } else {
      this.underglowMat.color.setHex(0x00d4ff);
      this.underglowMat.opacity = 0.36;
      this.kyraEyeMat.emissive.setHex(0xff9900);
      this.kyraEyeMat.emissiveIntensity = 2.2;
      this.kyraHarnessMat.color.setHex(0xff2bd6);
      this.kyraHarnessMat.emissive.setHex(0xff2bd6);
      this.kyraHarnessMat.emissiveIntensity = 1.9;
    }
  }

  public triggerBoost(duration = 0.9): void {
    this.boostTimer = Math.max(this.boostTimer, duration);
  }

  public getSpeedKmh(): number {
    return Math.round(Math.abs(this.speed) * 5.0);
  }

  public getSpeedRatio(): number {
    const maxS = this.beastMode ? 37.8 : 28;
    return this.speed / maxS;
  }

  public update(
    dt: number,
    elapsed: number,
    input: InputState,
    colliders: CircleCollider[],
    onHitPedestal: () => void,
    onLandmarkNear?: (kind: CircleCollider['kind']) => void
  ): void {
    const beastMult = this.beastMode ? 1.35 : 1.0;
    const boostMult = this.boostTimer > 0 ? 1.24 : 1.0;
    if (this.boostTimer > 0) this.boostTimer -= dt;

    const maxSpeed = 28 * beastMult * boostMult;
    const maxReverse = -11 * beastMult;
    const accel = 26 * beastMult;
    const brakeDecel = 34;

    if (input.forward) {
      this.speed += accel * dt;
    } else if (input.backward) {
      if (this.speed > 1.5) {
        this.speed -= brakeDecel * dt;
      } else {
        this.speed -= 16 * dt;
      }
    } else {
      // Smooth rolling drag
      this.speed *= Math.max(0, 1 - 2.2 * dt);
      if (Math.abs(this.speed) < 0.08) this.speed = 0;
    }

    this.speed = Math.max(maxReverse, Math.min(maxSpeed, this.speed));

    const steerInput = (input.left ? 1 : 0) - (input.right ? 1 : 0);
    const wasDrifting = this.isDrifting;
    this.isDrifting = input.drift && Math.abs(this.speed) > 8 && Math.abs(steerInput) > 0;

    if (this.isDrifting) {
      this.driftCharge = Math.min(1.4, this.driftCharge + dt);
      this.speed *= Math.max(0, 1 - 0.35 * dt);
    } else {
      if (wasDrifting && this.driftCharge > 0.45) {
        this.triggerBoost(0.65);
      }
      this.driftCharge = 0;
    }

    const speedFactor = Math.min(1, Math.abs(this.speed) / 7.5);
    const dirSign = this.speed >= 0 ? 1 : -1;
    const turnRate = (this.isDrifting ? 3.25 : 2.35) * speedFactor;
    this.heading += steerInput * turnRate * dirSign * dt;

    // Slight lateral drift feel
    const targetSlide = this.isDrifting ? steerInput * 5.2 : 0;
    this.lateralSlide += (targetSlide - this.lateralSlide) * Math.min(1, dt * 8);

    const fwdX = Math.sin(this.heading);
    const fwdZ = Math.cos(this.heading);
    const rightX = Math.cos(this.heading);
    const rightZ = -Math.sin(this.heading);

    this.x += (fwdX * this.speed + rightX * this.lateralSlide) * dt;
    this.z += (fwdZ * this.speed + rightZ * this.lateralSlide) * dt;

    // Keep inside plaza perimeter with soft bounce
    if (this.x > PLAZA_LIMIT) {
      this.x = PLAZA_LIMIT;
      this.speed *= 0.45;
    } else if (this.x < -PLAZA_LIMIT) {
      this.x = -PLAZA_LIMIT;
      this.speed *= 0.45;
    }
    if (this.z > PLAZA_LIMIT) {
      this.z = PLAZA_LIMIT;
      this.speed *= 0.45;
    } else if (this.z < -PLAZA_LIMIT) {
      this.z = -PLAZA_LIMIT;
      this.speed *= 0.45;
    }

    // Circle colliders
    const carRadius = 1.45;
    for (const c of colliders) {
      const dx = this.x - c.x;
      const dz = this.z - c.z;
      const distSq = dx * dx + dz * dz;
      const minDist = carRadius + c.radius;

      if (onLandmarkNear && (c.kind === 'bench' || c.kind === 'kizomba') && distSq < (minDist + 5.5) ** 2) {
        onLandmarkNear(c.kind);
      }

      if (distSq < minDist * minDist) {
        const dist = Math.sqrt(distSq) || 0.001;
        const nx = dx / dist;
        const nz = dz / dist;

        if (c.kind === 'pedestal') {
          // Push car safely away from the central P pedestal & trigger Express Repair
          this.x = c.x + nx * (minDist + 1.6);
          this.z = c.z + nz * (minDist + 1.6);
          this.speed = 0;
          this.lateralSlide = 0;
          onHitPedestal();
          break;
        } else {
          this.x = c.x + nx * (minDist + 0.08);
          this.z = c.z + nz * (minDist + 0.08);
          this.speed *= 0.38;
        }
      }
    }

    // Subtle body roll & pitch suspension
    const targetRoll = -steerInput * speedFactor * (this.isDrifting ? 0.14 : 0.075);
    const targetPitch = input.forward ? -0.035 : input.backward ? 0.045 : 0;
    this.rollAngle += (targetRoll - this.rollAngle) * Math.min(1, dt * 10);
    this.pitchAngle += (targetPitch - this.pitchAngle) * Math.min(1, dt * 10);
    this.bodyTilt.rotation.z = this.rollAngle;
    this.bodyTilt.rotation.x = this.pitchAngle;

    // Spin wheels
    for (const w of this.wheels) {
      w.rotation.x += this.speed * dt * 2.2;
    }

    // Animate Kyra's tail bobbing with speed
    const wagSpeed = 4 + Math.abs(this.speed) * 0.45 + (this.beastMode ? 5 : 0);
    this.kyraTail.rotation.z = Math.sin(elapsed * wagSpeed) * 0.32;

    // Turbo flames
    const showFlames = this.beastMode || this.boostTimer > 0;
    for (const f of this.turboFlames) {
      f.visible = showFlames && this.speed > 4;
      if (f.visible) {
        const s = 0.75 + Math.sin(elapsed * 40) * 0.25;
        f.scale.set(1, s, 1);
      }
    }

    // Spawn drift / Modo Bestia trails
    this.trailAccum += dt;
    if ((this.isDrifting || (this.beastMode && Math.abs(this.speed) > 9)) && this.trailAccum > 0.032) {
      this.trailAccum = 0;
      const trailColor = this.beastMode
        ? Math.random() < 0.5
          ? 0xffb800
          : 0xff2bd6
        : 0x00d4ff;
      this.spawnTrail(trailColor);
    }

    this.updateTrails(dt);
    this.syncTransform();
  }

  private spawnTrail(colorHex: number): void {
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.78
    });
    const fwdX = Math.sin(this.heading);
    const fwdZ = Math.cos(this.heading);
    const rightX = Math.cos(this.heading);
    const rightZ = -Math.sin(this.heading);

    for (const side of [-0.82, 0.82]) {
      const m = new THREE.Mesh(this.trailGeo, mat.clone());
      m.position.set(
        this.x - fwdX * 1.45 + rightX * side,
        0.04,
        this.z - fwdZ * 1.45 + rightZ * side
      );
      m.rotation.y = this.heading;
      this.scene.add(m);
      this.trails.push({ mesh: m, life: 0, maxLife: this.beastMode ? 0.65 : 0.45 });
    }
  }

  public updateTrails(dt: number): void {
    for (let i = this.trails.length - 1; i >= 0; i--) {
      const tr = this.trails[i];
      tr.life += dt;
      if (tr.life >= tr.maxLife) {
        this.scene.remove(tr.mesh);
        (tr.mesh.material as THREE.Material).dispose();
        this.trails.splice(i, 1);
        continue;
      }
      const mat = tr.mesh.material as THREE.MeshBasicMaterial;
      mat.opacity = 0.75 * (1 - tr.life / tr.maxLife);
    }
  }

  private syncTransform(): void {
    this.root.position.set(this.x, 0, this.z);
    this.root.rotation.y = this.heading;
  }
}
