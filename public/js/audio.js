// Música e efeitos gerados por Web Audio (sem arquivos externos).
let ctx = null, master = null, enabled = true, volume = 0.5, step = 0, timer = 0;
const CHORDS = [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]];
const mtof = m => 440 * Math.pow(2, (m - 69) / 12);

function tone(freq, t0, dur, type, gain, dest, lp = 1200) {
  const o = ctx.createOscillator(), g = ctx.createGain(), f = ctx.createBiquadFilter();
  o.type = type; o.frequency.value = freq; f.type = 'lowpass'; f.frequency.value = lp;
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.linearRampToValueAtTime(gain, t0 + Math.min(1.5, dur * 0.3));
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(f); f.connect(g); g.connect(dest); o.start(t0); o.stop(t0 + dur + 0.1);
}
function chord() {
  const t = ctx.currentTime, ch = CHORDS[step++ % CHORDS.length];
  ch.forEach(m => { tone(mtof(m - 12), t, 7, 'triangle', 0.1, master, 700); tone(mtof(m), t, 6, 'sine', 0.05, master, 1400); });
  [0, 1, 2, 1, 2, 0, 1, 2].forEach((n, i) => tone(mtof(ch[n] + 12), t + 0.5 + i * 0.7, 1.4, 'sine', 0.045, master, 2400));
}

export const audio = {
  start() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      ctx = new AC(); master = ctx.createGain(); master.gain.value = enabled ? volume : 0; master.connect(ctx.destination);
      chord(); timer = setInterval(chord, 5600);
    }
    if (ctx.state === 'suspended') ctx.resume();
  },
  set(on, vol) {
    enabled = on; volume = vol;
    if (master) master.gain.setTargetAtTime(on ? vol : 0, ctx.currentTime, 0.2);
  },
  sfx(kind) {
    if (!ctx || !enabled) return;
    const t = ctx.currentTime, out = ctx.createGain(); out.gain.value = Math.min(1, volume * 1.6); out.connect(ctx.destination);
    if (kind === 'swing') { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'sawtooth'; o.frequency.setValueAtTime(500, t); o.frequency.exponentialRampToValueAtTime(120, t + 0.14);
      g.gain.setValueAtTime(0.08, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.15); o.connect(g); g.connect(out); o.start(t); o.stop(t + 0.16); }
    else if (kind === 'hit') { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'square'; o.frequency.setValueAtTime(220, t); o.frequency.exponentialRampToValueAtTime(60, t + 0.12);
      g.gain.setValueAtTime(0.14, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.14); o.connect(g); g.connect(out); o.start(t); o.stop(t + 0.15); }
    else if (kind === 'hurt') { tone(150, t, 0.25, 'sawtooth', 0.12, out, 600); }
    else if (kind === 'level') { [60, 64, 67, 72].forEach((m, i) => tone(mtof(m), t + i * 0.12, 0.6, 'triangle', 0.12, out, 3000)); }
    else if (kind === 'coin' || kind === 'ui') { tone(kind === 'coin' ? 1320 : 880, t, 0.18, 'sine', 0.1, out, 4000); }
    else if (kind === 'magic') { tone(mtof(72), t, 0.5, 'sine', 0.1, out, 4000); tone(mtof(79), t + 0.1, 0.5, 'sine', 0.08, out, 4000); }
  },
};
