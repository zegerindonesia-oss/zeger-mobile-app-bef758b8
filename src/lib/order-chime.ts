import { getAudioContext } from './audio';

// Custom tone: drop a file at public/sounds/rider-new-order.mp3 to override the synth chime.
const CUSTOM_URL = '/sounds/rider-new-order.mp3';
let timer: number | null = null;
let audioEl: HTMLAudioElement | null = null;

function synthChime() {
  try {
    const ctx = getAudioContext();
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    const notes = [1318, 1568, 2093, 1568, 2093]; // "ti-ti-tit" ascending ding
    notes.forEach((f, i) => {
      const t = ctx.currentTime + i * 0.13;
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'triangle';
      o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.6, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
      o.connect(g); g.connect(ctx.destination);
      o.start(t); o.stop(t + 0.13);
    });
  } catch { /* ignore */ }
}

export function startOrderChime() {
  stopOrderChime();
  const a = new Audio(CUSTOM_URL);
  a.loop = true;
  a.play().then(() => { audioEl = a; }).catch(() => {
    synthChime();
    timer = window.setInterval(synthChime, 1600);
  });
  if (navigator.vibrate) navigator.vibrate([400, 150, 400, 150, 400]);
}

export function stopOrderChime() {
  if (timer) { clearInterval(timer); timer = null; }
  if (audioEl) { audioEl.pause(); audioEl = null; }
  if (navigator.vibrate) navigator.vibrate(0);
}
