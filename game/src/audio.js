// Synthesised sound: a puttering engine, wind over the airframe, and
// soft chimes for gates and deliveries. All WebAudio, no audio files,
// started on the first user gesture as browsers require.

export function makeAudio() {
  let ctx = null, engine = null, engineGain = null, windGain = null, muted = false;

  function ensure() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    // Engine: two detuned saws through a lowpass, pitch follows throttle.
    engine = ctx.createOscillator();
    engine.type = 'sawtooth';
    const sub = ctx.createOscillator();
    sub.type = 'square';
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    engine.connect(filter); sub.connect(filter);
    filter.connect(engineGain); engineGain.connect(ctx.destination);
    engine.start(); sub.start();
    engine.sub = sub;
    // Wind: filtered noise, gain follows airspeed.
    const len = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;
    const band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = 700;
    band.Q.value = 0.6;
    windGain = ctx.createGain();
    windGain.gain.value = 0;
    noise.connect(band); band.connect(windGain); windGain.connect(ctx.destination);
    noise.start();
  }

  function tone(freq, dur, type = 'sine', gain = 0.12, when = 0) {
    if (!ctx || muted) return;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    const t0 = ctx.currentTime + when;
    osc.type = type;
    osc.frequency.value = freq;
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(gain, t0 + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g); g.connect(ctx.destination);
    osc.start(t0); osc.stop(t0 + dur + 0.05);
  }

  return {
    start: ensure,
    toggleMute() { muted = !muted; return muted; },
    update(plane, flying) {
      if (!ctx) return;
      const t = ctx.currentTime;
      const rpm = flying && plane.fuel > 0 ? 46 + plane.throttle * 74 : 0;
      engine.frequency.setTargetAtTime(rpm, t, 0.08);
      engine.sub.frequency.setTargetAtTime(rpm * 0.5 + 1, t, 0.08);
      engineGain.gain.setTargetAtTime(muted || !flying ? 0 : 0.028 + plane.throttle * 0.03, t, 0.1);
      windGain.gain.setTargetAtTime(
        muted || !flying ? 0 : Math.min(0.075, plane.speed / 1400), t, 0.15);
    },
    gate() { tone(880, 0.35); tone(1318, 0.5, 'sine', 0.1, 0.09); },
    drop() { tone(392, 0.25, 'triangle', 0.14); },
    delivered() { tone(659, 0.3); tone(880, 0.3, 'sine', 0.11, 0.1); tone(1175, 0.55, 'sine', 0.1, 0.2); },
    thud() { tone(72, 0.4, 'sine', 0.3); tone(48, 0.5, 'triangle', 0.22, 0.02); },
    warn() { tone(1175, 0.14, 'square', 0.045); },
    fanfare() { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.6, 'triangle', 0.13, i * 0.13)); },
  };
}
