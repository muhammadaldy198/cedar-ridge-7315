// FIRELINE procedural audio: engine drone and drop chime, no files.
let audio = null;
export function ensureAudio() {
  if (audio) return;
  try {
    const ac = new (window.AudioContext || window.webkitAudioContext)();
    const osc = ac.createOscillator(); osc.type = 'sawtooth';
    const gain = ac.createGain(); gain.gain.value = 0.03;
    const filter = ac.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 420;
    osc.connect(filter).connect(gain).connect(ac.destination); osc.start();
    audio = { ac, osc, gain };
  } catch { audio = null; }
}
export function engineNote(throttle) {
  if (audio) audio.osc.frequency.value = 58 + throttle * 64;
}
export function chime(good) {
  if (!audio) return;
  const o = audio.ac.createOscillator(), g = audio.ac.createGain();
  o.frequency.value = good ? 880 : 520; g.gain.value = 0.06;
  o.connect(g).connect(audio.ac.destination);
  o.start(); g.gain.exponentialRampToValueAtTime(0.001, audio.ac.currentTime + 0.5);
  o.stop(audio.ac.currentTime + 0.55);
}
