// Generación de 3 alertas sonoras claramente diferenciadas usando Web Audio API

let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;

  if (!sharedAudioCtx) {
    sharedAudioCtx = new AudioCtx();
  }
  if (sharedAudioCtx.state === 'suspended') {
    sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

export function unlockAudio() {
  getAudioContext();
}

/**
 * 1. ACCESO PERMITIDO:
 * Acorde alegre y limpio de 3 notas ascendentes (Do6 -> Mi6 -> Sol6).
 */
export function playSuccessBeep() {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const notes = [
      { freq: 1046.5, start: 0, dur: 0.11, peak: 0.24 },
      { freq: 1318.5, start: 0.085, dur: 0.12, peak: 0.26 },
      { freq: 1567.98, start: 0.175, dur: 0.24, peak: 0.28 },
    ];

    for (const n of notes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(n.freq, now + n.start);

      gain.gain.setValueAtTime(0.001, now + n.start);
      gain.gain.exponentialRampToValueAtTime(n.peak, now + n.start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + n.start + n.dur);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + n.start);
      osc.stop(now + n.start + n.dur + 0.02);
    }
  } catch {
    // Silenciar si el navegador bloquea el audio
  }
}

/**
 * 2. ENTRADA YA UTILIZADA (DUPLICADA):
 * Doble pulso bitonal de advertencia medio-agudo ("bi-bo, bi-bo").
 */
export function playDuplicateWarningBeep() {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const pulses = [0, 0.24];

    for (const offset of pulses) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(680, now + offset);
      osc.frequency.setValueAtTime(460, now + offset + 0.09);

      gain.gain.setValueAtTime(0.001, now + offset);
      gain.gain.exponentialRampToValueAtTime(0.36, now + offset + 0.012);
      gain.gain.setValueAtTime(0.32, now + offset + 0.15);
      gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.2);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + offset);
      osc.stop(now + offset + 0.21);
    }
  } catch {
    // Silenciar si el navegador bloquea el audio
  }
}

/**
 * 3. CÓDIGO NO ENCONTRADO EN LA BASE DE DATOS:
 * Triple zumbido grave y contundente descendente ("BZZZ - BZZZ - BZZZ") muy distinguible.
 */
export function playErrorBeep() {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const buzzes = [
      { start: 0, dur: 0.14, freq: 205 },
      { start: 0.18, dur: 0.14, freq: 165 },
      { start: 0.36, dur: 0.26, freq: 118 },
    ];

    for (const b of buzzes) {
      const oscMain = ctx.createOscillator();
      const oscSub = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();

      oscMain.type = 'sawtooth';
      oscMain.frequency.setValueAtTime(b.freq, now + b.start);

      oscSub.type = 'square';
      oscSub.frequency.setValueAtTime(b.freq * 0.5, now + b.start);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(900, now + b.start);

      gain.gain.setValueAtTime(0.001, now + b.start);
      gain.gain.exponentialRampToValueAtTime(0.32, now + b.start + 0.015);
      gain.gain.setValueAtTime(0.28, now + b.start + b.dur - 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, now + b.start + b.dur);

      oscMain.connect(filter);
      oscSub.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);

      oscMain.start(now + b.start);
      oscSub.start(now + b.start);
      oscMain.stop(now + b.start + b.dur + 0.02);
      oscSub.stop(now + b.start + b.dur + 0.02);
    }
  } catch {
    // Silenciar si el navegador bloquea el audio
  }
}
