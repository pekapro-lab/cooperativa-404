import * as THREE from 'three';
import { createEnvelopeTexture, createPlazaFloorTexture, createSignTexture } from './textures';
import type { CircleCollider } from './types';

export const PLAZA_LIMIT = 50.5;

export interface LetterItem {
  id: number;
  x: number;
  z: number;
  collected: boolean;
  group: THREE.Group;
  envelope: THREE.Mesh;
  beacon: THREE.Mesh;
  ring: THREE.Mesh;
  toast: string;
}

export interface PawItem {
  id: number;
  x: number;
  z: number;
  collected: boolean;
  group: THREE.Group;
  hint: string;
}

export interface BoostPad {
  x: number;
  z: number;
  radius: number;
}

interface Particle {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
}

export class PlazaWorld {
  public readonly colliders: CircleCollider[] = [];
  public readonly letters: LetterItem[] = [];
  public readonly paws: PawItem[] = [];
  public readonly boostPads: BoostPad[] = [];

  private readonly scene: THREE.Scene;
  private readonly pSculpture: THREE.Group;
  private readonly pSegments: THREE.MeshStandardMaterial[] = [];
  private readonly pLight: THREE.PointLight;
  private readonly pHaloRing: THREE.Mesh;
  private readonly kizombaRings: THREE.Mesh[] = [];
  private readonly stars: THREE.Points;
  private readonly particles: Particle[] = [];
  private readonly particleGeo = new THREE.BoxGeometry(0.24, 0.24, 0.24);
  private litSegments = 0;
  private celebrateTimer = 0;

  constructor(scene: THREE.Scene) {
    this.scene = scene;

    // Sky & Fog
    scene.background = new THREE.Color(0x070b1a);
    scene.fog = new THREE.FogExp2(0x070b1a, 0.0062);

    // Base nocturnal lighting
    const hemi = new THREE.HemisphereLight(0x5577cc, 0x101428, 1.0);
    scene.add(hemi);

    const moon = new THREE.DirectionalLight(0xaad0ff, 0.85);
    moon.position.set(28, 46, 22);
    scene.add(moon);

    this.stars = this.buildStars();
    this.buildPlazaFloorAndBorder();

    const pBuilt = this.buildCentralP();
    this.pSculpture = pBuilt.sculpture;
    this.pLight = pBuilt.light;
    this.pHaloRing = pBuilt.halo;

    this.buildBench();
    this.buildKizombaColumn();
    this.buildGarajeCopi();
    this.buildMailbox404();
    this.buildStreetlampsAndTrees();
    this.buildBoostPadsAndCones();
    this.buildLetters();
    this.buildPaws();
  }

  private buildStars(): THREE.Points {
    const count = 900;
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const palette = [
      new THREE.Color(0xffffff),
      new THREE.Color(0x88eeff),
      new THREE.Color(0xff99ee),
      new THREE.Color(0xffe099)
    ];

    for (let i = 0; i < count; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.random() * Math.PI * 0.44;
      const r = 135 + Math.random() * 45;
      positions[i * 3] = Math.sin(phi) * Math.cos(theta) * r;
      positions[i * 3 + 1] = Math.cos(phi) * r + 8;
      positions[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * r;

      const c = palette[i % palette.length];
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const mat = new THREE.PointsMaterial({
      size: 1.35,
      vertexColors: true,
      transparent: true,
      opacity: 0.9,
      fog: false
    });
    const pts = new THREE.Points(geo, mat);
    this.scene.add(pts);
    return pts;
  }

  private buildPlazaFloorAndBorder(): void {
    const floorTex = createPlazaFloorTexture();
    const floorMat = new THREE.MeshStandardMaterial({
      map: floorTex,
      roughness: 0.55,
      metalness: 0.25
    });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(114, 114), floorMat);
    floor.rotation.x = -Math.PI / 2;
    this.scene.add(floor);

    // Concentric neon rings around the center of The Empty Square
    const ringColors = [0x00f0ff, 0xff2bd6, 0x2979ff];
    [8.5, 19, 34].forEach((radius, idx) => {
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(radius - 0.16, radius + 0.16, 72),
        new THREE.MeshBasicMaterial({
          color: ringColors[idx],
          transparent: true,
          opacity: idx === 0 ? 0.55 : 0.26,
          side: THREE.DoubleSide
        })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.025;
      this.scene.add(ring);
    });

    // Perimeter stone curb + glowing neon bollards
    const curbMat = new THREE.MeshStandardMaterial({
      color: 0x1a223c,
      roughness: 0.7,
      metalness: 0.2
    });
    const half = 54;
    const curbLen = half * 2 + 2;
    const curbConfigs = [
      { x: 0, z: -half, w: curbLen, d: 2 },
      { x: 0, z: half, w: curbLen, d: 2 },
      { x: -half, z: 0, w: 2, d: curbLen },
      { x: half, z: 0, w: 2, d: curbLen }
    ];
    for (const c of curbConfigs) {
      const curb = new THREE.Mesh(new THREE.BoxGeometry(c.w, 0.85, c.d), curbMat);
      curb.position.set(c.x, 0.425, c.z);
      this.scene.add(curb);
    }

    const bollardMat = new THREE.MeshStandardMaterial({ color: 0x232d4f, roughness: 0.5, metalness: 0.4 });
    const cyanCapMat = new THREE.MeshStandardMaterial({
      color: 0x00f0ff,
      emissive: 0x00f0ff,
      emissiveIntensity: 1.6
    });
    const magentaCapMat = new THREE.MeshStandardMaterial({
      color: 0xff2bd6,
      emissive: 0xff2bd6,
      emissiveIntensity: 1.6
    });

    const bollardGeo = new THREE.CylinderGeometry(0.24, 0.28, 1.35, 10);
    const capGeo = new THREE.CylinderGeometry(0.26, 0.26, 0.22, 10);

    let bIdx = 0;
    for (let pos = -48; pos <= 48; pos += 12) {
      const spots = [
        [pos, -52.8],
        [pos, 52.8],
        [-52.8, pos],
        [52.8, pos]
      ];
      for (const [bx, bz] of spots) {
        const post = new THREE.Mesh(bollardGeo, bollardMat);
        post.position.set(bx, 0.9, bz);
        this.scene.add(post);

        const cap = new THREE.Mesh(capGeo, bIdx % 2 === 0 ? cyanCapMat : magentaCapMat);
        cap.position.set(bx, 1.65, bz);
        this.scene.add(cap);
        bIdx++;
      }
    }
  }

  private buildCentralP(): {
    sculpture: THREE.Group;
    light: THREE.PointLight;
    halo: THREE.Mesh;
  } {
    const baseGroup = new THREE.Group();
    this.scene.add(baseGroup);

    // Stepped circular pedestal
    const pedMat = new THREE.MeshStandardMaterial({
      color: 0x151d38,
      roughness: 0.35,
      metalness: 0.55
    });
    const lowerPed = new THREE.Mesh(new THREE.CylinderGeometry(4.4, 4.9, 0.7, 36), pedMat);
    lowerPed.position.y = 0.35;
    baseGroup.add(lowerPed);

    const upperPed = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.8, 0.65, 36), pedMat);
    upperPed.position.y = 1.0;
    baseGroup.add(upperPed);

    const halo = new THREE.Mesh(
      new THREE.TorusGeometry(4.35, 0.12, 12, 48),
      new THREE.MeshStandardMaterial({
        color: 0xff2bd6,
        emissive: 0xff2bd6,
        emissiveIntensity: 1.6
      })
    );
    halo.rotation.x = Math.PI / 2;
    halo.position.y = 0.75;
    baseGroup.add(halo);

    // Rotating 8-segment Neon P
    const sculpture = new THREE.Group();
    sculpture.position.y = 1.45;
    baseGroup.add(sculpture);

    const segmentDefs: Array<{
      x: number;
      y: number;
      w: number;
      h: number;
      rz?: number;
      color: number;
    }> = [
      // 4 vertical stem segments (bottom -> top)
      { x: -1.65, y: 1.05, w: 1.05, h: 1.95, color: 0xff2bd6 },
      { x: -1.65, y: 3.1, w: 1.05, h: 1.95, color: 0x00f0ff },
      { x: -1.65, y: 5.15, w: 1.05, h: 1.95, color: 0xff2bd6 },
      { x: -1.65, y: 7.2, w: 1.05, h: 1.95, color: 0x00f0ff },
      // 4 loop segments forming the bold curved P bowl
      { x: 0.25, y: 7.75, w: 2.8, h: 0.98, color: 0xff2bd6 },
      { x: 1.95, y: 6.9, w: 1.02, h: 1.85, rz: 0.36, color: 0x00f0ff },
      { x: 1.95, y: 5.2, w: 1.02, h: 1.85, rz: -0.36, color: 0xff2bd6 },
      { x: 0.25, y: 4.35, w: 2.8, h: 0.98, color: 0x00f0ff }
    ];

    for (const seg of segmentDefs) {
      const mat = new THREE.MeshStandardMaterial({
        color: 0x262244,
        emissive: new THREE.Color(seg.color),
        emissiveIntensity: 0.22,
        roughness: 0.25,
        metalness: 0.3
      });
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(seg.w, seg.h, 0.88), mat);
      mesh.position.set(seg.x, seg.y, 0);
      if (seg.rz) mesh.rotation.z = seg.rz;
      sculpture.add(mesh);
      this.pSegments.push(mat);
    }

    const light = new THREE.PointLight(0xff2bd6, 18, 36, 1.5);
    light.position.set(0, 6.2, 0);
    baseGroup.add(light);

    this.colliders.push({
      x: 0,
      z: 0,
      radius: 4.85,
      kind: 'pedestal',
      label: 'La P Giratoria'
    });

    return { sculpture, light, halo };
  }

  private buildBench(): void {
    const bx = -28;
    const bz = -16;
    const group = new THREE.Group();
    group.position.set(bx, 0, bz);
    group.rotation.y = Math.PI * 0.25;
    this.scene.add(group);

    const woodMat = new THREE.MeshStandardMaterial({ color: 0x6b4428, roughness: 0.65 });
    const neonAmber = new THREE.MeshStandardMaterial({
      color: 0xffb800,
      emissive: 0xffa600,
      emissiveIntensity: 1.5
    });

    // Seat & backrest
    const seat = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.24, 1.3), woodMat);
    seat.position.y = 0.78;
    group.add(seat);

    const back = new THREE.Mesh(new THREE.BoxGeometry(4.6, 1.0, 0.2), woodMat);
    back.position.set(0, 1.45, -0.55);
    back.rotation.x = -0.18;
    group.add(back);

    // Glowing side frames
    for (const sx of [-2.1, 2.1]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.2, 1.25), neonAmber);
      leg.position.set(sx, 0.6, 0);
      group.add(leg);
    }

    // Floating holographic sign
    const signTex = createSignTexture(
      'Banco de las buenas preguntas',
      'The Empty Square · Station 404',
      '#ffb800'
    );
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(5.6, 2.1),
      new THREE.MeshBasicMaterial({ map: signTex, transparent: true, side: THREE.DoubleSide })
    );
    sign.position.set(0, 3.6, 0);
    group.add(sign);

    const warmLight = new THREE.PointLight(0xffb84d, 10, 18, 1.6);
    warmLight.position.set(0, 3.2, 0.8);
    group.add(warmLight);

    this.colliders.push({
      x: bx,
      z: bz,
      radius: 2.6,
      kind: 'bench',
      label: 'Banco de las buenas preguntas'
    });
  }

  private buildKizombaColumn(): void {
    const kx = 30;
    const kz = -18;
    const group = new THREE.Group();
    group.position.set(kx, 0, kz);
    this.scene.add(group);

    const bodyMat = new THREE.MeshStandardMaterial({
      color: 0x161c36,
      roughness: 0.35,
      metalness: 0.65
    });
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.25, 6.2, 18), bodyMat);
    pillar.position.y = 3.1;
    group.add(pillar);

    // Pulsing equalizer rings
    const ringCols = [0xff2bd6, 0x00f0ff, 0xff2bd6, 0x00f0ff];
    for (let i = 0; i < 4; i++) {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(1.38, 0.11, 10, 32),
        new THREE.MeshStandardMaterial({
          color: ringCols[i],
          emissive: ringCols[i],
          emissiveIntensity: 1.7
        })
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 1.4 + i * 1.2;
      group.add(ring);
      this.kizombaRings.push(ring);
    }

    const signTex = createSignTexture('COLUMNITA DE KIZOMBA', 'Ritmo nocturno · 100 BPM', '#ff2bd6');
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(4.8, 1.8),
      new THREE.MeshBasicMaterial({ map: signTex, transparent: true, side: THREE.DoubleSide })
    );
    sign.position.set(0, 7.6, 0);
    sign.rotation.y = -Math.PI * 0.25;
    group.add(sign);

    const kLight = new THREE.PointLight(0xff2bd6, 12, 22, 1.6);
    kLight.position.set(0, 5.2, 0);
    group.add(kLight);

    this.colliders.push({
      x: kx,
      z: kz,
      radius: 1.8,
      kind: 'kizomba',
      label: 'Columnita de Kizomba'
    });
  }

  private buildGarajeCopi(): void {
    const gx = 0;
    const gz = -45;
    const group = new THREE.Group();
    group.position.set(gx, 0, gz);
    this.scene.add(group);

    const steelMat = new THREE.MeshStandardMaterial({
      color: 0x111a33,
      roughness: 0.4,
      metalness: 0.7
    });
    const neonBlue = new THREE.MeshStandardMaterial({
      color: 0x00d4ff,
      emissive: 0x2979ff,
      emissiveIntensity: 2.0
    });

    // Two tall neon arch pillars + roof beam
    for (const px of [-6.2, 6.2]) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(1.1, 6.4, 1.4), steelMat);
      col.position.set(px, 3.2, 0);
      group.add(col);

      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.22, 6.0, 1.5), neonBlue);
      stripe.position.set(px > 0 ? px - 0.56 : px + 0.56, 3.2, 0);
      group.add(stripe);
    }

    const roof = new THREE.Mesh(new THREE.BoxGeometry(14.2, 1.1, 2.6), steelMat);
    roof.position.set(0, 6.6, 0);
    group.add(roof);

    // Glowing floor bay
    const pad = new THREE.Mesh(
      new THREE.PlaneGeometry(11.4, 6.5),
      new THREE.MeshBasicMaterial({
        color: 0x00d4ff,
        transparent: true,
        opacity: 0.14
      })
    );
    pad.rotation.x = -Math.PI / 2;
    pad.position.set(0, 0.03, 1.6);
    group.add(pad);

    const signTex = createSignTexture('GARAJE COPI', 'Si tiene ruedas, funciona', '#00d4ff');
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(9.5, 3.2),
      new THREE.MeshBasicMaterial({ map: signTex, transparent: true, side: THREE.DoubleSide })
    );
    sign.position.set(0, 8.6, 0.2);
    group.add(sign);

    const gLight = new THREE.PointLight(0x2979ff, 18, 28, 1.5);
    gLight.position.set(0, 5.2, 2.5);
    group.add(gLight);

    // Colliders for the two arch pillars so you can drive through the bay!
    this.colliders.push({ x: gx - 6.2, z: gz, radius: 1.15, kind: 'garage' });
    this.colliders.push({ x: gx + 6.2, z: gz, radius: 1.15, kind: 'garage' });
  }

  private buildMailbox404(): void {
    const mx = 13;
    const mz = 13;
    const group = new THREE.Group();
    group.position.set(mx, 0, mz);
    group.rotation.y = -Math.PI * 0.75;
    this.scene.add(group);

    const post = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.24, 1.8, 10),
      new THREE.MeshStandardMaterial({ color: 0x1c2748, metalness: 0.6, roughness: 0.4 })
    );
    post.position.y = 0.9;
    group.add(post);

    const box = new THREE.Mesh(
      new THREE.BoxGeometry(1.1, 0.85, 1.5),
      new THREE.MeshStandardMaterial({
        color: 0x112046,
        emissive: 0x00aaff,
        emissiveIntensity: 0.45,
        metalness: 0.5,
        roughness: 0.3
      })
    );
    box.position.y = 2.05;
    group.add(box);

    const slot = new THREE.Mesh(
      new THREE.BoxGeometry(0.75, 0.14, 0.1),
      new THREE.MeshStandardMaterial({
        color: 0xff2bd6,
        emissive: 0xff2bd6,
        emissiveIntensity: 2.0
      })
    );
    slot.position.set(0, 2.15, 0.76);
    group.add(slot);

    const signTex = createSignTexture('BUZÓN 404', 'Cartas de la Cooperativa', '#00f0ff');
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(3.4, 1.3),
      new THREE.MeshBasicMaterial({ map: signTex, transparent: true, side: THREE.DoubleSide })
    );
    sign.position.set(0, 3.6, 0);
    group.add(sign);

    this.colliders.push({ x: mx, z: mz, radius: 1.2, kind: 'mailbox', label: 'Buzón Station 404' });
  }

  private buildStreetlampsAndTrees(): void {
    // 8 neon streetlamps
    const lampSpots = [
      [-24, -36],
      [24, -36],
      [-38, 0],
      [38, 0],
      [-24, 36],
      [24, 36],
      [-38, 28],
      [38, 28]
    ];
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x1b2440, metalness: 0.7, roughness: 0.35 });
    const bulbMat = new THREE.MeshStandardMaterial({
      color: 0x99f3ff,
      emissive: 0x00e5ff,
      emissiveIntensity: 2.2
    });

    for (const [lx, lz] of lampSpots) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.2, 7.2, 8), poleMat);
      pole.position.set(lx, 3.6, lz);
      this.scene.add(pole);

      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 10), bulbMat);
      bulb.position.set(lx, 7.35, lz);
      this.scene.add(bulb);

      this.colliders.push({ x: lx, z: lz, radius: 0.75, kind: 'obstacle' });
    }

    // Stylized nocturnal perimeter trees
    const treeSpots = [
      [-45, -44],
      [-46, -26],
      [-46, 14],
      [-44, 44],
      [-14, 46],
      [14, 46],
      [44, 44],
      [46, 14],
      [45, -24],
      [45, -44],
      [-28, -46],
      [28, -46]
    ];
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x261d2f, roughness: 0.85 });
    const crownMat = new THREE.MeshStandardMaterial({
      color: 0x132b4f,
      emissive: 0x0a3d6e,
      emissiveIntensity: 0.35,
      roughness: 0.7
    });

    for (const [tx, tz] of treeSpots) {
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.5, 2.4, 7), trunkMat);
      trunk.position.set(tx, 1.2, tz);
      this.scene.add(trunk);

      const crown1 = new THREE.Mesh(new THREE.ConeGeometry(2.3, 4.2, 7), crownMat);
      crown1.position.set(tx, 4.1, tz);
      this.scene.add(crown1);

      const crown2 = new THREE.Mesh(new THREE.ConeGeometry(1.65, 3.0, 7), crownMat);
      crown2.position.set(tx, 6.0, tz);
      this.scene.add(crown2);

      this.colliders.push({ x: tx, z: tz, radius: 1.35, kind: 'obstacle' });
    }
  }

  private buildBoostPadsAndCones(): void {
    const pads: Array<{ x: number; z: number; rot: number }> = [
      { x: -18, z: 20, rot: -Math.PI * 0.25 },
      { x: 22, z: 4, rot: Math.PI * 0.5 }
    ];
    const padMat = new THREE.MeshStandardMaterial({
      color: 0x00f0ff,
      emissive: 0x00f0ff,
      emissiveIntensity: 1.5,
      transparent: true,
      opacity: 0.75
    });

    for (const p of pads) {
      const pad = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.12, 5.2), padMat);
      pad.position.set(p.x, 0.06, p.z);
      pad.rotation.y = p.rot;
      this.scene.add(pad);
      this.boostPads.push({ x: p.x, z: p.z, radius: 2.8 });
    }
  }

  private buildLetters(): void {
    const envTex = createEnvelopeTexture();
    const letterData: Array<{ x: number; z: number; toast: string }> = [
      { x: 0, z: 24, toast: '📮 Carta 1: «Arranca el circuito nocturno de The Empty Square.»' },
      { x: 20, z: 18, toast: '📮 Carta 2: «Buzón 404 abierto — sin cadenas ni barreras.»' },
      { x: 34, z: -4, toast: '📮 Carta 3: «La columnita de kizomba marca el paso.»' },
      { x: 22, z: -32, toast: '📮 Carta 4: «Sol pintó la ruta de magenta y cian.»' },
      { x: 0, z: -36, toast: '📮 Carta 5: «Garaje Copi: bajito, aerodinámico y sin alerón.»' },
      { x: -24, z: -28, toast: '📮 Carta 6: «Buenas preguntas bajo las farolas de la plaza.»' },
      { x: -34, z: 4, toast: '📮 Carta 7: «Kyra vigila cada curva como un zorro negro.»' },
      { x: -20, z: 30, toast: '📮 Carta 8: «¡Última carta! La P Giratoria arde en neón.»' }
    ];

    const envMat = new THREE.MeshStandardMaterial({
      map: envTex,
      emissive: 0x334477,
      emissiveIntensity: 0.45,
      roughness: 0.25
    });

    letterData.forEach((ld, i) => {
      const group = new THREE.Group();
      group.position.set(ld.x, 0, ld.z);
      this.scene.add(group);

      const envelope = new THREE.Mesh(new THREE.BoxGeometry(1.75, 1.2, 0.22), envMat);
      envelope.position.y = 1.65;
      group.add(envelope);

      const beacon = new THREE.Mesh(
        new THREE.CylinderGeometry(0.18, 0.72, 13, 12, 1, true),
        new THREE.MeshBasicMaterial({
          color: i % 2 === 0 ? 0x00f0ff : 0xff2bd6,
          transparent: true,
          opacity: 0.22,
          side: THREE.DoubleSide,
          depthWrite: false
        })
      );
      beacon.position.y = 6.5;
      group.add(beacon);

      const ring = new THREE.Mesh(
        new THREE.RingGeometry(1.1, 1.45, 28),
        new THREE.MeshBasicMaterial({
          color: i % 2 === 0 ? 0x00f0ff : 0xff2bd6,
          transparent: true,
          opacity: 0.65,
          side: THREE.DoubleSide
        })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.05;
      group.add(ring);

      this.letters.push({
        id: i + 1,
        x: ld.x,
        z: ld.z,
        collected: false,
        group,
        envelope,
        beacon,
        ring,
        toast: ld.toast
      });
    });
  }

  private buildPaws(): void {
    const pawSpots: Array<{ x: number; z: number; hint: string }> = [
      { x: -35, z: -22, hint: '🐾 Huella escondida tras el Banco de las Buenas Preguntas' },
      { x: 11, z: -47, hint: '🐾 Huella secreta junto al Garaje Copi' },
      { x: 38, z: -25, hint: '🐾 Huella nocturna detrás de la Columnita de Kizomba' }
    ];

    const padMat = new THREE.MeshStandardMaterial({
      color: 0xffb800,
      emissive: 0xff8800,
      emissiveIntensity: 1.9
    });
    const toeMat = new THREE.MeshStandardMaterial({
      color: 0xff2bd6,
      emissive: 0xff2bd6,
      emissiveIntensity: 1.9
    });

    pawSpots.forEach((ps, idx) => {
      const group = new THREE.Group();
      group.position.set(ps.x, 0.45, ps.z);
      this.scene.add(group);

      // Main pad
      const mainPad = new THREE.Mesh(new THREE.SphereGeometry(0.5, 12, 10), padMat);
      mainPad.scale.set(1.15, 0.35, 1.0);
      group.add(mainPad);

      // 4 toes
      const toeOffsets = [
        [-0.55, 0.55],
        [-0.2, 0.78],
        [0.2, 0.78],
        [0.55, 0.55]
      ];
      for (const [ox, oz] of toeOffsets) {
        const toe = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), toeMat);
        toe.scale.set(1, 0.45, 1.15);
        toe.position.set(ox, 0.04, -oz);
        group.add(toe);
      }

      const glowRing = new THREE.Mesh(
        new THREE.RingGeometry(0.9, 1.2, 24),
        new THREE.MeshBasicMaterial({
          color: 0xffb800,
          transparent: true,
          opacity: 0.55,
          side: THREE.DoubleSide
        })
      );
      glowRing.rotation.x = -Math.PI / 2;
      glowRing.position.y = -0.38;
      group.add(glowRing);

      this.paws.push({
        id: idx + 1,
        x: ps.x,
        z: ps.z,
        collected: false,
        group,
        hint: ps.hint
      });
    });
  }

  public setLitSegments(count: number): void {
    this.litSegments = Math.max(0, Math.min(this.pSegments.length, count));
    for (let i = 0; i < this.pSegments.length; i++) {
      const mat = this.pSegments[i];
      if (i < this.litSegments) {
        mat.color.setHex(i % 2 === 0 ? 0xff77e6 : 0x77f8ff);
        mat.emissiveIntensity = 2.4;
      } else {
        mat.color.setHex(0x262244);
        mat.emissiveIntensity = 0.22;
      }
    }
    this.pLight.intensity = 16 + this.litSegments * 4.5;
    if (this.litSegments === this.pSegments.length) {
      this.celebrateTimer = 4.5;
      this.spawnBurst(0, 7.5, 0, 0xff2bd6, 36);
      this.spawnBurst(0, 8.5, 0, 0x00f0ff, 36);
    }
  }

  public resetCollectibles(): void {
    this.celebrateTimer = 0;
    this.setLitSegments(0);
    for (const l of this.letters) {
      l.collected = false;
      l.group.visible = true;
    }
    for (const p of this.paws) {
      p.collected = false;
      p.group.visible = true;
    }
  }

  public spawnBurst(x: number, y: number, z: number, colorHex: number, count = 18): void {
    const mat = new THREE.MeshBasicMaterial({ color: colorHex });
    for (let i = 0; i < count; i++) {
      const mesh = new THREE.Mesh(this.particleGeo, mat);
      mesh.position.set(x, y, z);
      const angle = Math.random() * Math.PI * 2;
      const spd = 3 + Math.random() * 9;
      this.scene.add(mesh);
      this.particles.push({
        mesh,
        vx: Math.cos(angle) * spd,
        vy: 3.5 + Math.random() * 7.5,
        vz: Math.sin(angle) * spd,
        life: 0,
        maxLife: 0.55 + Math.random() * 0.5
      });
    }
  }

  public update(dt: number, elapsed: number, beatPulse: number): void {
    // Rotate central P (faster during victory celebration)
    const rotSpeed = this.celebrateTimer > 0 ? 2.4 : 0.72 + this.litSegments * 0.06;
    this.pSculpture.rotation.y += rotSpeed * dt;
    this.pHaloRing.rotation.z += dt * 0.6;

    // Gentle pulse on unlit segments
    for (let i = this.litSegments; i < this.pSegments.length; i++) {
      this.pSegments[i].emissiveIntensity = 0.18 + Math.sin(elapsed * 2.5 + i * 0.7) * 0.1;
    }

    if (this.celebrateTimer > 0) {
      this.celebrateTimer -= dt;
      if (Math.random() < dt * 4.5) {
        const col = Math.random() < 0.5 ? 0xff2bd6 : 0x00f0ff;
        this.spawnBurst(
          (Math.random() - 0.5) * 6,
          6 + Math.random() * 5,
          (Math.random() - 0.5) * 6,
          col,
          16
        );
      }
    }

    // Pulse kizomba speaker rings to music beat
    this.kizombaRings.forEach((ring, i) => {
      const s = 1 + beatPulse * (0.22 - i * 0.025);
      ring.scale.set(s, s, 1);
    });

    // Subtle starfield drift
    this.stars.rotation.y = elapsed * 0.008;

    // Animate letters
    for (const l of this.letters) {
      if (l.collected) continue;
      l.envelope.rotation.y = elapsed * 2.0 + l.id;
      l.envelope.position.y = 1.65 + Math.sin(elapsed * 3.0 + l.id) * 0.3;
      const rs = 1 + Math.sin(elapsed * 4 + l.id) * 0.12;
      l.ring.scale.set(rs, rs, 1);
    }

    // Animate hidden paw prints
    for (const p of this.paws) {
      if (p.collected) continue;
      p.group.rotation.y = elapsed * 1.4 + p.id;
      p.group.position.y = 0.45 + Math.sin(elapsed * 3.2 + p.id) * 0.12;
    }

    // Update particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.life += dt;
      if (pt.life >= pt.maxLife) {
        this.scene.remove(pt.mesh);
        this.particles.splice(i, 1);
        continue;
      }
      pt.vy -= 14 * dt;
      pt.mesh.position.x += pt.vx * dt;
      pt.mesh.position.y = Math.max(0.1, pt.mesh.position.y + pt.vy * dt);
      pt.mesh.position.z += pt.vz * dt;
      const remain = 1 - pt.life / pt.maxLife;
      pt.mesh.scale.setScalar(remain);
    }
  }
}
