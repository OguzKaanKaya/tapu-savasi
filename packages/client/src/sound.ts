// Dosyasız basit ses efektleri (Web Audio ile üretilir).

const MUTE_KEY = 'monopoly:mute';
let ctx: AudioContext | null = null;
let muted = (() => {
  try {
    return localStorage.getItem(MUTE_KEY) === '1';
  } catch {
    return false;
  }
})();

export const isMuted = () => muted;
export function setMuted(v: boolean) {
  muted = v;
  try {
    localStorage.setItem(MUTE_KEY, v ? '1' : '0');
  } catch {
    /* önemli değil */
  }
}

function audio(): AudioContext | null {
  if (muted || typeof window === 'undefined' || !('AudioContext' in window)) return null;
  ctx ??= new AudioContext();
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

// Tarayıcılar sesi ilk dokunuştan sonra açar
if (typeof window !== 'undefined') {
  const unlock = () => {
    if (!muted) audio();
    window.removeEventListener('pointerdown', unlock);
  };
  window.addEventListener('pointerdown', unlock);
}

function tone(freq: number, dur: number, opts: { type?: OscillatorType; gain?: number; at?: number; to?: number } = {}) {
  const a = audio();
  if (!a) return;
  const t = a.currentTime + (opts.at ?? 0);
  const osc = a.createOscillator();
  const g = a.createGain();
  osc.type = opts.type ?? 'sine';
  osc.frequency.setValueAtTime(freq, t);
  if (opts.to) osc.frequency.exponentialRampToValueAtTime(opts.to, t + dur);
  g.gain.setValueAtTime(opts.gain ?? 0.08, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g).connect(a.destination);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

export const sfx = {
  dice() {
    for (let i = 0; i < 6; i++) tone(180 + Math.random() * 260, 0.05, { type: 'square', gain: 0.04, at: i * 0.07 });
  },
  turn() {
    tone(660, 0.18, { gain: 0.09 });
    tone(990, 0.28, { gain: 0.09, at: 0.15 });
  },
  coinUp() {
    tone(880, 0.09, { type: 'triangle', gain: 0.07 });
    tone(1320, 0.16, { type: 'triangle', gain: 0.07, at: 0.08 });
  },
  coinDown() {
    tone(520, 0.12, { type: 'triangle', gain: 0.07, to: 300 });
  },
  card() {
    tone(400, 0.12, { type: 'sawtooth', gain: 0.03, to: 900 });
  },
  bankrupt() {
    [440, 370, 311, 220].forEach((f, i) => tone(f, 0.3, { type: 'sawtooth', gain: 0.05, at: i * 0.18 }));
  },
  win() {
    [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.25, { type: 'triangle', gain: 0.08, at: i * 0.13 }));
  },
};
