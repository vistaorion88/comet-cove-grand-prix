// Synthesized WebAudio: engine hum that follows speed, countdown beeps,
// pickup chimes, boost whoosh, spin wobble and a finish jingle.
// No audio files; everything starts on the first user gesture.

export function createAudio() {
  let ctx = null, engine = null, engineGain = null, muted = false;

  function ensure() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return true; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    engine = ctx.createOscillator();
    engine.type = 'sawtooth';
    engine.frequency.value = 55;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 520;
    engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    engine.connect(filter).connect(engineGain).connect(ctx.destination);
    engine.start();
    return true;
  }

  function tone(freq, dur, type = 'sine', vol = 0.16, slideTo = null, delay = 0) {
    if (!ctx || muted) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  function noise(dur, vol, fromHz, toHz) {
    if (!ctx || muted) return;
    const t0 = ctx.currentTime;
    const buffer = ctx.createBuffer(1, ctx.sampleRate * dur, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(fromHz, t0);
    filter.frequency.exponentialRampToValueAtTime(toHz, t0 + dur);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    src.connect(filter).connect(gain).connect(ctx.destination);
    src.start(t0);
  }

  return {
    unlock() { ensure(); },
    toggleMute() {
      muted = !muted;
      if (engineGain) engineGain.gain.value = 0;
      return muted;
    },
    engine(speedRatio, racing) {
      if (!ctx || !engine) return;
      const target = muted || !racing ? 0 : 0.028 + speedRatio * 0.05;
      engineGain.gain.setTargetAtTime(target, ctx.currentTime, 0.08);
      engine.frequency.setTargetAtTime(
        52 + speedRatio * 165, ctx.currentTime, 0.06);
    },
    event(type, isPlayer) {
      if (!ctx || muted) return;
      if (type === 'count') tone(440, 0.16, 'square', 0.12);
      else if (type === 'go') tone(880, 0.42, 'square', 0.16);
      else if (type === 'pickup' && isPlayer) {
        tone(784, 0.1, 'sine', 0.16); tone(1175, 0.16, 'sine', 0.16, null, 0.08);
      } else if ((type === 'boost' || type === 'driftBoost') && isPlayer) {
        noise(0.55, 0.2, 500, 2600);
      } else if (type === 'spin' && isPlayer) {
        tone(620, 0.7, 'triangle', 0.18, 140);
      } else if (type === 'shieldBlock' && isPlayer) {
        tone(1046, 0.2, 'sine', 0.18, 1568);
      } else if (type === 'lap' && isPlayer) {
        tone(659, 0.12, 'square', 0.1); tone(988, 0.2, 'square', 0.1, null, 0.1);
      } else if (type === 'finish' && isPlayer) {
        [523, 659, 784, 1046].forEach((f, i) =>
          tone(f, 0.34, 'triangle', 0.18, null, i * 0.14));
      }
    },
  };
}
