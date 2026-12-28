import * as THREE from 'three';
import { SoundEngine } from './audio';
import { PrototipoCar } from './car';
import { fetchStation404Info } from './station404';
import type { CameraMode, CircleCollider, GamePhase, InputState, StationInfo } from './types';
import { PLAZA_LIMIT, PlazaWorld } from './world';

const TOTAL_TIME_SECONDS = 120;

export class CooperativaGame {
  private readonly canvas: HTMLCanvasElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly world: PlazaWorld;
  private readonly car: PrototipoCar;
  private readonly sound = new SoundEngine();

  private phase: GamePhase = 'title';
  private cameraMode: CameraMode = 'chase';
  private timeLeft = TOTAL_TIME_SECONDS;
  private collectedLetters = 0;
  private collectedPaws = 0;
  private choquesP = 0;
  private repairTaps = 0;
  private benchToastShown = false;
  private kizombaToastShown = false;
  private stationInfo: StationInfo = {
    live: false,
    headline: '🛰️ Station 404 · «Que la P nunca deje de girar.»',
    benchQuote: 'Banco de las buenas preguntas: «¿Qué construirías si nadie cerrara la plaza de noche?»'
  };

  private readonly input: InputState = {
    forward: false,
    backward: false,
    left: false,
    right: false,
    drift: false
  };

  private readonly camPos = new THREE.Vector3(0, 14, 52);
  private readonly camLook = new THREE.Vector3(0, 4, 0);
  private lastFrameTime = performance.now();
  private elapsed = 0;
  private rafId = 0;

  // DOM refs
  private readonly hudEl = document.getElementById('hud')!;
  private readonly timerEl = document.getElementById('hud-timer')!;
  private readonly timerPillEl = document.getElementById('hud-timer-pill')!;
  private readonly lettersEl = document.getElementById('hud-letters')!;
  private readonly pawsEl = document.getElementById('hud-paws')!;
  private readonly pawsPillEl = document.getElementById('hud-paws-pill')!;
  private readonly speedEl = document.getElementById('hud-speed')!;
  private readonly speedWrapEl = document.getElementById('speed-wrap')!;
  private readonly beastTagEl = document.getElementById('beast-tag')!;
  private readonly toastContainerEl = document.getElementById('toast-container')!;
  private readonly radarCanvas = document.getElementById('radar-canvas') as HTMLCanvasElement;
  private readonly radarCtx = this.radarCanvas.getContext('2d')!;

  private readonly titleOverlayEl = document.getElementById('title-overlay')!;
  private readonly stationStatusEl = document.getElementById('station-status')!;
  private readonly repairOverlayEl = document.getElementById('repair-overlay')!;
  private readonly repairCountEl = document.getElementById('repair-count')!;
  private readonly repairDots = [
    document.getElementById('rdot-1')!,
    document.getElementById('rdot-2')!,
    document.getElementById('rdot-3')!
  ];
  private readonly endOverlayEl = document.getElementById('end-overlay')!;
  private readonly endBadgeEl = document.getElementById('end-badge')!;
  private readonly endTitleEl = document.getElementById('end-title')!;
  private readonly endSubtitleEl = document.getElementById('end-subtitle')!;
  private readonly scoreTableEl = document.getElementById('score-table')!;
  private readonly scoreTotalEl = document.getElementById('score-total')!;
  private readonly touchControlsEl = document.getElementById('touch-controls')!;
  private readonly btnAudioEl = document.getElementById('btn-audio')!;

  constructor() {
    this.canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      powerPreference: 'high-performance'
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.28;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.2, 260);
    this.camera.position.copy(this.camPos);

    this.world = new PlazaWorld(this.scene);
    this.car = new PrototipoCar(this.scene);

    this.bindEvents();
    this.loadStationInfo();
    this.autoDetectTouch();

    this.lastFrameTime = performance.now();
    this.loop();
  }

  private loadStationInfo(): void {
    void fetchStation404Info().then((info) => {
      this.stationInfo = info;
      this.stationStatusEl.textContent = info.headline;
    });
  }

  private autoDetectTouch(): void {
    const isTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
    if (isTouch) {
      this.touchControlsEl.dataset.preferred = '1';
    }
  }

  private bindEvents(): void {
    window.addEventListener('resize', () => {
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(window.innerWidth, window.innerHeight);
    });

    // Buttons
    document.getElementById('btn-start')!.addEventListener('click', () => this.startGame());
    document.getElementById('btn-replay')!.addEventListener('click', () => this.startGame());
    document.getElementById('btn-repair-tap')!.addEventListener('click', () => this.handleRepairTap());

    document.getElementById('btn-cam')!.addEventListener('click', () => this.cycleCamera());
    document.getElementById('btn-reset')!.addEventListener('click', () => {
      if (this.phase === 'playing') {
        this.car.resetPosition();
        this.showToast('↺ PROTOTIPO 001 devuelto al punto de salida.');
      }
    });
    this.btnAudioEl.addEventListener('click', () => {
      this.sound.init();
      const muted = this.sound.toggleMute();
      this.btnAudioEl.textContent = muted ? '🔇' : '🔊';
    });
    document.getElementById('btn-touch-toggle')!.addEventListener('click', () => {
      this.touchControlsEl.classList.toggle('hidden');
    });

    // Keyboard
    window.addEventListener('keydown', (e) => {
      if (this.phase === 'repair') {
        if (e.code === 'Space' || e.code === 'Enter') {
          e.preventDefault();
          this.handleRepairTap();
        }
        return;
      }

      if (e.code === 'ArrowUp' || e.code === 'KeyW') this.input.forward = true;
      if (e.code === 'ArrowDown' || e.code === 'KeyS') this.input.backward = true;
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') this.input.left = true;
      if (e.code === 'ArrowRight' || e.code === 'KeyD') this.input.right = true;
      if (e.code === 'Space') {
        if (this.phase === 'playing') e.preventDefault();
        this.input.drift = true;
      }

      if (this.phase === 'playing') {
        if (e.code === 'KeyR') {
          this.car.resetPosition();
          this.showToast('↺ Posición reiniciada.');
        } else if (e.code === 'KeyC') {
          this.cycleCamera();
        } else if (e.code === 'KeyM') {
          this.sound.init();
          const muted = this.sound.toggleMute();
          this.btnAudioEl.textContent = muted ? '🔇' : '🔊';
        }
      }
    });

    window.addEventListener('keyup', (e) => {
      if (e.code === 'ArrowUp' || e.code === 'KeyW') this.input.forward = false;
      if (e.code === 'ArrowDown' || e.code === 'KeyS') this.input.backward = false;
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') this.input.left = false;
      if (e.code === 'ArrowRight' || e.code === 'KeyD') this.input.right = false;
      if (e.code === 'Space') this.input.drift = false;
    });

    // Touch buttons
    const bindTouch = (id: string, key: keyof InputState) => {
      const btn = document.getElementById(id)!;
      const set = (val: boolean) => (e: Event) => {
        e.preventDefault();
        this.input[key] = val;
        btn.classList.toggle('active', val);
      };
      btn.addEventListener('pointerdown', set(true));
      btn.addEventListener('pointerup', set(false));
      btn.addEventListener('pointerleave', set(false));
      btn.addEventListener('pointercancel', set(false));
    };
    bindTouch('touch-left', 'left');
    bindTouch('touch-right', 'right');
    bindTouch('touch-gas', 'forward');
    bindTouch('touch-brake', 'backward');
    bindTouch('touch-drift', 'drift');
  }

  private cycleCamera(): void {
    const order: CameraMode[] = ['chase', 'wide', 'low'];
    const idx = (order.indexOf(this.cameraMode) + 1) % order.length;
    this.cameraMode = order[idx];
    const names: Record<CameraMode, string> = {
      chase: '🎥 Cámara: Clásica',
      wide: '🎥 Cámara: Panorámica',
      low: '🎥 Cámara: Baja deportiva'
    };
    this.showToast(names[this.cameraMode]);
  }

  private startGame(): void {
    this.sound.init();
    this.phase = 'playing';
    this.timeLeft = TOTAL_TIME_SECONDS;
    this.collectedLetters = 0;
    this.collectedPaws = 0;
    this.choquesP = 0;
    this.repairTaps = 0;
    this.benchToastShown = false;
    this.kizombaToastShown = false;

    this.input.forward = false;
    this.input.backward = false;
    this.input.left = false;
    this.input.right = false;
    this.input.drift = false;

    this.world.resetCollectibles();
    this.car.resetPosition();
    this.car.setBeastMode(false);

    this.titleOverlayEl.classList.add('hidden');
    this.repairOverlayEl.classList.add('hidden');
    this.endOverlayEl.classList.add('hidden');
    this.hudEl.classList.remove('hidden');

    if (this.touchControlsEl.dataset.preferred === '1') {
      this.touchControlsEl.classList.remove('hidden');
    }

    this.beastTagEl.classList.add('hidden');
    this.speedWrapEl.classList.remove('beast');
    this.pawsPillEl.classList.remove('beast-active');
    this.timerPillEl.classList.remove('urgent');

    this.updateHud();
    this.showToast('🚀 ¡Motores en marcha! Recoge las 8 cartas y enciende la P Giratoria.');
  }

  private triggerExpressRepair(): void {
    if (this.phase !== 'playing') return;
    this.choquesP++;
    this.phase = 'repair';
    this.repairTaps = 0;
    this.sound.playBonk();
    this.world.spawnBurst(this.car.x, 1.0, this.car.z, 0x00d4ff, 20);

    this.repairCountEl.textContent = '0';
    this.repairDots.forEach((d) => d.classList.remove('done'));
    this.repairOverlayEl.classList.remove('hidden');
  }

  private handleRepairTap(): void {
    if (this.phase !== 'repair') return;
    this.repairTaps++;
    this.sound.playWrenchTap(this.repairTaps);
    this.world.spawnBurst(this.car.x, 1.1, this.car.z, 0xffb800, 12);

    this.repairCountEl.textContent = String(Math.min(3, this.repairTaps));
    if (this.repairTaps >= 1 && this.repairTaps <= 3) {
      this.repairDots[this.repairTaps - 1].classList.add('done');
    }

    if (this.repairTaps >= 3) {
      this.phase = 'playing';
      this.repairOverlayEl.classList.add('hidden');
      this.showToast('🔧 ¡Reparación exprés completada! ¡A rodar!');
    }
  }

  private checkCollectibles(): void {
    // 8 Letters
    for (const l of this.world.letters) {
      if (l.collected) continue;
      const dx = this.car.x - l.x;
      const dz = this.car.z - l.z;
      if (dx * dx + dz * dz < 3.1 * 3.1) {
        l.collected = true;
        l.group.visible = false;
        this.collectedLetters++;
        this.world.setLitSegments(this.collectedLetters);
        this.world.spawnBurst(l.x, 1.5, l.z, this.collectedLetters % 2 === 0 ? 0x00f0ff : 0xff2bd6, 24);
        this.sound.playLetterCollect(this.collectedLetters);
        this.showToast(l.toast);
        this.updateHud();

        if (this.collectedLetters >= this.world.letters.length) {
          this.finishGame('victory');
          return;
        }
      }
    }

    // 3 Hidden Paw Prints -> Modo Bestia
    for (const p of this.world.paws) {
      if (p.collected) continue;
      const dx = this.car.x - p.x;
      const dz = this.car.z - p.z;
      if (dx * dx + dz * dz < 2.8 * 2.8) {
        p.collected = true;
        p.group.visible = false;
        this.collectedPaws++;
        this.world.spawnBurst(p.x, 0.8, p.z, 0xffb800, 26);
        this.sound.playPawCollect(this.collectedPaws);

        if (this.collectedPaws >= this.world.paws.length) {
          this.car.setBeastMode(true);
          this.beastTagEl.classList.remove('hidden');
          this.speedWrapEl.classList.add('beast');
          this.pawsPillEl.classList.add('beast-active');
          this.showToast('🦊 ¡MODO BESTIA ACTIVADO! +35% velocidad, turbo neón y Kyra al máximo.', true);
        } else {
          this.showToast(`${p.hint} (${this.collectedPaws}/3)`, true);
        }
        this.updateHud();
      }
    }

    // Boost pads
    for (const bp of this.world.boostPads) {
      const dx = this.car.x - bp.x;
      const dz = this.car.z - bp.z;
      if (dx * dx + dz * dz < bp.radius * bp.radius) {
        this.car.triggerBoost(0.75);
      }
    }
  }

  private handleLandmarkNear(kind: CircleCollider['kind']): void {
    if (kind === 'bench' && !this.benchToastShown) {
      this.benchToastShown = true;
      this.showToast(`🪑 ${this.stationInfo.benchQuote}`);
    } else if (kind === 'kizomba' && !this.kizombaToastShown) {
      this.kizombaToastShown = true;
      this.showToast('🎵 Columnita de Kizomba: el pulso de The Empty Square.');
    }
  }

  private finishGame(result: 'victory' | 'timeup'): void {
    this.phase = result;
    this.sound.updateEngine(0, false, false, false);
    if (result === 'victory') {
      this.sound.playVictory();
    }

    const timeBonus = Math.round(Math.max(0, this.timeLeft) * 15);
    const letterScore = this.collectedLetters * 250;
    const cleanPBonus = Math.max(0, 600 - this.choquesP * 150);
    const beastBonus = this.car.beastMode ? 500 : 0;
    const total = timeBonus + letterScore + cleanPBonus + beastBonus;

    this.endBadgeEl.textContent =
      result === 'victory' ? '¡LA P GIRATORIA AL 100%!' : 'SE APAGÓ EL NEÓN';
    this.endTitleEl.textContent =
      result === 'victory' ? '¡PLAZA ILUMINADA, COLEGA!' : 'TIEMPO CUMPLIDO';
    this.endSubtitleEl.textContent =
      result === 'victory'
        ? `Has recogido las 8 cartas con ${this.formatTime(this.timeLeft)} de sobra. ¡Que la P nunca deje de girar!`
        : `Recogiste ${this.collectedLetters}/8 cartas en The Empty Square. ¡A por la revancha!`;

    this.scoreTableEl.innerHTML = `
      <div class="score-row">
        <span>⏱️ Tiempo restante (${this.formatTime(this.timeLeft)})</span>
        <span class="val">+${timeBonus}</span>
      </div>
      <div class="score-row">
        <span>📮 Cartas recogidas (${this.collectedLetters} / 8)</span>
        <span class="val">+${letterScore}</span>
      </div>
      <div class="score-row">
        <span>🛡️ Choques contra la P (${this.choquesP})</span>
        <span class="val">+${cleanPBonus}</span>
      </div>
      <div class="score-row bonus">
        <span>🦊 Bonus Modo Bestia (${this.collectedPaws} / 3 huellas)</span>
        <span class="val">+${beastBonus}</span>
      </div>
    `;
    this.scoreTotalEl.textContent = String(total);
    this.endOverlayEl.classList.remove('hidden');
  }

  private formatTime(sec: number): string {
    const s = Math.max(0, Math.ceil(sec));
    const m = Math.floor(s / 60);
    const rem = s % 60;
    return `${m}:${rem.toString().padStart(2, '0')}`;
  }

  private updateHud(): void {
    this.timerEl.textContent = this.formatTime(this.timeLeft);
    this.timerPillEl.classList.toggle('urgent', this.timeLeft <= 20 && this.phase === 'playing');
    this.lettersEl.textContent = `${this.collectedLetters} / 8`;
    this.pawsEl.textContent = this.car.beastMode ? '🦊 BESTIA' : `🐾 ${this.collectedPaws} / 3`;
    this.speedEl.textContent = String(this.car.getSpeedKmh());
  }

  private drawRadar(): void {
    const ctx = this.radarCtx;
    const w = this.radarCanvas.width;
    const h = this.radarCanvas.height;
    const cx = w / 2;
    const cy = h / 2;
    const scale = (w * 0.44) / PLAZA_LIMIT;

    ctx.clearRect(0, 0, w, h);

    // Subtle concentric rings
    ctx.strokeStyle = 'rgba(0, 240, 255, 0.16)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(cx, cy, w * 0.22, 0, Math.PI * 2);
    ctx.arc(cx, cy, w * 0.42, 0, Math.PI * 2);
    ctx.stroke();

    // Central P dot
    ctx.fillStyle = '#ff2bd6';
    ctx.beginPath();
    ctx.arc(cx, cy, 4.5, 0, Math.PI * 2);
    ctx.fill();

    // Remaining letters
    for (const l of this.world.letters) {
      if (l.collected) continue;
      const lx = cx + l.x * scale;
      const ly = cy + l.z * scale;
      ctx.fillStyle = '#00f0ff';
      ctx.beginPath();
      ctx.arc(lx, ly, 3.6, 0, Math.PI * 2);
      ctx.fill();
    }

    // Player directional triangle
    const px = cx + this.car.x * scale;
    const py = cy + this.car.z * scale;
    ctx.save();
    ctx.translate(px, py);
    // In world coords, heading=PI means -Z (up on radar), heading=0 means +Z (down)
    ctx.rotate(-this.car.heading + Math.PI);
    ctx.fillStyle = this.car.beastMode ? '#ffb800' : '#ffffff';
    ctx.beginPath();
    ctx.moveTo(0, -6.5);
    ctx.lineTo(4.5, 5);
    ctx.lineTo(-4.5, 5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  private showToast(text: string, isBeast = false): void {
    const el = document.createElement('div');
    el.className = isBeast ? 'toast beast' : 'toast';
    el.textContent = text;
    this.toastContainerEl.appendChild(el);
    while (this.toastContainerEl.children.length > 1) {
      this.toastContainerEl.removeChild(this.toastContainerEl.firstChild!);
    }
    window.setTimeout(() => {
      el.remove();
    }, 3400);
  }

  private updateCamera(dt: number): void {
    if (this.phase === 'title') {
      // Cinematic orbit around The Empty Square & spinning neon P
      const angle = this.elapsed * 0.22;
      const targetPos = new THREE.Vector3(Math.sin(angle) * 23, 10.5, Math.cos(angle) * 23);
      this.camPos.lerp(targetPos, Math.min(1, dt * 3));
      this.camLook.lerp(new THREE.Vector3(0, 3.8, 0), Math.min(1, dt * 4));
      this.camera.position.copy(this.camPos);
      this.camera.lookAt(this.camLook);
      return;
    }

    const fwdX = Math.sin(this.car.heading);
    const fwdZ = Math.cos(this.car.heading);

    const cfg =
      this.cameraMode === 'wide'
        ? { dist: 15.5, height: 8.6, lookAhead: 7.5 }
        : this.cameraMode === 'low'
          ? { dist: 8.2, height: 3.1, lookAhead: 8.5 }
          : { dist: 11.2, height: 5.2, lookAhead: 6.5 };

    const desiredPos = new THREE.Vector3(
      this.car.x - fwdX * cfg.dist,
      cfg.height,
      this.car.z - fwdZ * cfg.dist
    );
    const desiredLook = new THREE.Vector3(
      this.car.x + fwdX * cfg.lookAhead,
      1.6,
      this.car.z + fwdZ * cfg.lookAhead
    );

    this.camPos.lerp(desiredPos, Math.min(1, dt * 7.5));
    this.camLook.lerp(desiredLook, Math.min(1, dt * 10));
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camLook);
  }

  private loop = (): void => {
    this.rafId = window.requestAnimationFrame(this.loop);
    const now = performance.now();
    const dt = Math.min(0.05, (now - this.lastFrameTime) / 1000);
    this.lastFrameTime = now;
    this.elapsed += dt;

    const beatPulse = this.sound.getBeatPulse();
    this.world.update(dt, this.elapsed, beatPulse);

    if (this.phase === 'playing') {
      this.timeLeft = Math.max(0, this.timeLeft - dt);
      this.car.update(
        dt,
        this.elapsed,
        this.input,
        this.world.colliders,
        () => this.triggerExpressRepair(),
        (kind) => this.handleLandmarkNear(kind)
      );
      this.checkCollectibles();
      this.sound.updateEngine(
        this.car.getSpeedRatio(),
        this.car.isDrifting,
        this.car.beastMode,
        true
      );
      this.updateHud();
      this.drawRadar();

      if (this.timeLeft <= 0 && this.phase === 'playing') {
        this.finishGame('timeup');
      }
    } else {
      this.car.updateTrails(dt);
      this.sound.updateEngine(0, false, false, false);
    }

    this.updateCamera(dt);
    this.renderer.render(this.scene, this.camera);
  };

  public dispose(): void {
    window.cancelAnimationFrame(this.rafId);
    this.sound.dispose();
    this.renderer.dispose();
  }
}
