export type GamePhase = 'title' | 'playing' | 'repair' | 'victory' | 'timeup';

export type CameraMode = 'chase' | 'wide' | 'low';

export interface InputState {
  forward: boolean;
  backward: boolean;
  left: boolean;
  right: boolean;
  drift: boolean;
}

export interface CircleCollider {
  x: number;
  z: number;
  radius: number;
  kind: 'pedestal' | 'obstacle' | 'bench' | 'kizomba' | 'garage' | 'mailbox';
  label?: string;
}

export interface StationInfo {
  live: boolean;
  headline: string;
  benchQuote: string;
}
