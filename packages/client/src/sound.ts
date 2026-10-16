// Dosyasız ses efektleri: Web Audio ile sentezlenir (gürültü + filtre + rezonans).
// Zar sesi gerçek zarın masaya çarpmasını taklit eder: kısa, tiz tıkırtılar + gövde "tok"u,
// sekmeler fizikteki gibi giderek sıklaşır ve söner.

const MUTE_KEY = 'monopoly:mute';
let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let noiseBuf: AudioBuffer | null = null;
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
  if (!ctx) {
    ctx = new AudioContext();
    // Ana çıkış: aynı anda çok ses çalınca patlamasın diye kompresör
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.knee.value = 10;
    comp.ratio.value = 4;
    master = ctx.createGain();
    master.gain.value = 0.9;
    master.connect(comp).connect(ctx.destination);
  }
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

/** 1 saniyelik beyaz gürültü (bir kez üretilir, her seste tekrar kullanılır). */
function noise(a: AudioContext): AudioBuffer {
  if (noiseBuf) return noiseBuf;
  noiseBuf = a.createBuffer(1, a.sampleRate, a.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return noiseBuf;
}

function tone(freq: number, dur: number, opts: { type?: OscillatorType; gain?: number; at?: number; to?: number; attack?: number } = {}) {
  const a = audio();
  if (!a || !master) return;
  const t = a.currentTime + (opts.at ?? 0);
  const osc = a.createOscillator();
  const g = a.createGain();
  osc.type = opts.type ?? 'sine';
  osc.frequency.setValueAtTime(freq, t);
  if (opts.to) osc.frequency.exponentialRampToValueAtTime(opts.to, t + dur);
  const atk = opts.attack ?? 0.004;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(opts.gain ?? 0.08, t + atk);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g).connect(master);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

/** Filtrelenmiş kısa gürültü patlaması (tıkırtı, hışırtı). */
function burst(
  at: number,
  dur: number,
  opts: { freq: number; q?: number; gain?: number; type?: BiquadFilterType; sweepTo?: number; attack?: number },
) {
  const a = audio();
  if (!a || !master) return;
  const t = a.currentTime + at;
  const src = a.createBufferSource();
  src.buffer = noise(a);
  const f = a.createBiquadFilter();
  f.type = opts.type ?? 'bandpass';
  f.frequency.setValueAtTime(opts.freq, t);
  if (opts.sweepTo) f.frequency.exponentialRampToValueAtTime(opts.sweepTo, t + dur);
  f.Q.value = opts.q ?? 6;
  const g = a.createGain();
  const atk = opts.attack ?? 0.001;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(opts.gain ?? 0.3, t + atk);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(master);
  // Gürültünün farklı yerinden başla: her tıkırtı biraz farklı duyulsun.
  // Uzun seslerde (havadaki vuuş) 1 sn'lik gürültü yetmeyebilir: döngüye al.
  src.loop = true;
  src.start(t, Math.random() * 0.8);
  src.stop(t + dur + 0.05);
}

/** Zarın bir çarpması: tiz plastik/kemik tıkırtısı + kısa gövde tınısı + masa "tok"u. */
function diceHit(at: number, strength: number) {
  const s = Math.max(0.05, strength);
  const pitch = 2600 + Math.random() * 1600;
  burst(at, 0.035 + 0.02 * s, { freq: pitch, q: 9, gain: 0.55 * s });
  burst(at, 0.02, { freq: 6500, q: 1.5, gain: 0.18 * s, type: 'highpass' });
  // zarın köşe/kenar rezonansı
  tone(pitch * 0.62, 0.05 + 0.03 * s, { type: 'triangle', gain: 0.05 * s, at });
  // masaya vuruş (alçak, kısa)
  tone(170 + Math.random() * 60, 0.07, { type: 'sine', gain: 0.16 * s, at, to: 90 });
}

/** Bir zarın masaya değişleri: animasyondaki iniş ve ikinci değiş anlarında, sonda kısa yuvarlanma. */
function dieContacts(land: number, touch: number, settle: number) {
  diceHit(land, 1);
  diceHit(land + 0.013, 0.5); // iki köşe neredeyse aynı anda değer
  diceHit(touch, 0.42);
  diceHit(touch + 0.011, 0.2);
  for (let i = 0; i < 3; i++) diceHit(settle + i * 0.02, 0.12 - i * 0.03);
}

/** Zar animasyonu (styles.css: die-toss / die-toss-b) ile aynı zamanlar, saniye. */
const DICE_S = 1.1;
const DIE_A = { land: 0.62, touch: 0.9 }; // die-toss: %62 iner, %76 seker, %90 yeniden değer
const DIE_B = { land: 0.64, touch: 0.92 }; // die-toss-b

export const sfx = {
  /** Zar sesi: zarların ekranda masaya değdiği anlarda çarpma, durunca kısa yuvarlanma. */
  dice() {
    // havada: ince, yükselip alçalan hafif bir "vuuş" + dönerken çok hafif tiz tıkırtılar (inişe kadar)
    const air = DIE_A.land * DICE_S;
    burst(0, air, { freq: 3400, q: 3, gain: 0.05, sweepTo: 7200, attack: air * 0.45 });
    for (let t = 0.06; t < air - 0.05; t += 0.065 + Math.random() * 0.02) {
      burst(t, 0.012, { freq: 5800 + Math.random() * 2200, q: 10, gain: 0.03 + 0.03 * Math.sin((t / air) * Math.PI) });
    }
    dieContacts(DIE_A.land * DICE_S, DIE_A.touch * DICE_S, DICE_S * 0.95);
    dieContacts(DIE_B.land * DICE_S, DIE_B.touch * DICE_S, DICE_S * 0.97);
  },
  /** Piyonun bir kareye basması: hafif ahşap "tık". `at`: zıplamanın iniş anı (sn). */
  step(at = 0) {
    const f = 900 + Math.random() * 250;
    burst(at, 0.03, { freq: f, q: 5, gain: 0.07 });
    tone(f * 0.35, 0.04, { type: 'sine', gain: 0.03, to: f * 0.25, at });
  },
  /** Sıra sende: yumuşak iki notalı çan. */
  turn() {
    const bell = (f: number, at: number) => {
      tone(f, 0.9, { gain: 0.06, at, attack: 0.006 });
      tone(f * 2.01, 0.5, { gain: 0.02, at, attack: 0.006 });
      tone(f * 3.02, 0.25, { gain: 0.01, at, attack: 0.006 });
    };
    bell(784, 0);
    bell(1175, 0.16);
  },
  /** Para geldi: madeni para şıngırtısı (metalik, uyumsuz harmonikler). */
  coinUp() {
    const coin = (at: number, base: number) => {
      tone(base, 0.35, { gain: 0.045, at });
      tone(base * 1.48, 0.28, { gain: 0.035, at });
      tone(base * 2.31, 0.18, { gain: 0.025, at });
      burst(at, 0.02, { freq: 7000, q: 2, gain: 0.08, type: 'highpass' });
    };
    coin(0, 2100);
    coin(0.07, 2500);
    coin(0.15, 2900);
  },
  /** Para gitti: tek bozuk para, aşağı inen tını. */
  coinDown() {
    tone(1700, 0.22, { gain: 0.04, to: 1100 });
    tone(1700 * 1.48, 0.16, { gain: 0.025, to: 1500 });
    burst(0, 0.02, { freq: 6000, q: 2, gain: 0.06, type: 'highpass' });
    tone(420, 0.18, { type: 'triangle', gain: 0.04, at: 0.05, to: 260 });
  },
  /** Kart çekme: kâğıt hışırtısı + kartın masaya konması. */
  card() {
    burst(0, 0.22, { freq: 1800, q: 0.8, gain: 0.16, sweepTo: 5200, attack: 0.04 });
    burst(0.2, 0.05, { freq: 1200, q: 2, gain: 0.12 });
  },
  bankrupt() {
    [392, 330, 277, 196].forEach((f, i) => {
      tone(f, 0.45, { type: 'triangle', gain: 0.07, at: i * 0.2 });
      tone(f / 2, 0.45, { type: 'sine', gain: 0.05, at: i * 0.2 });
    });
  },
  win() {
    [523, 659, 784, 1047].forEach((f, i) => {
      tone(f, 0.6, { type: 'triangle', gain: 0.07, at: i * 0.13 });
      tone(f * 2, 0.3, { gain: 0.02, at: i * 0.13 });
    });
    // son notada parıltı
    for (let i = 0; i < 6; i++) tone(2000 + Math.random() * 2000, 0.15, { gain: 0.015, at: 0.55 + i * 0.05 });
  },
};
