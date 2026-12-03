// All sound is synthesised at run time with the Web Audio API: engine, tyres, wind
// and impacts. No audio files, no network.
export class GameAudio {
  constructor() {
    this.ctx = null;
    this.started = false;
    this.muted = false;
    this.master = null;
    this.engineGain = null;
    this.oscA = null;
    this.oscB = null;
    this.filter = null;
    this.noiseBuffer = null;
    this.slipGain = null;
    this.windGain = null;
    this.rpm = 0.2;
    this.load = 0;
    this.slip = 0;
    this.speed = 0;
  }

  start() {
    if (this.started) {
      if (this.ctx?.state === 'suspended') this.ctx.resume();
      return;
    }
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    this.ctx = new Ctx();
    const ctx = this.ctx;
    this.started = true;
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.42;
    this.master.connect(ctx.destination);

    this.noiseBuffer = this.makeNoise(2.5);

    // engine: two detuned saws through a low-pass, plus a sub
    this.filter = ctx.createBiquadFilter();
    this.filter.type = 'lowpass';
    this.filter.frequency.value = 900;
    this.filter.Q.value = 1.8;
    this.engineGain = ctx.createGain();
    this.engineGain.gain.value = 0.0;
    this.filter.connect(this.engineGain);
    this.engineGain.connect(this.master);

    this.oscA = ctx.createOscillator();
    this.oscA.type = 'sawtooth';
    this.oscA.frequency.value = 70;
    this.oscB = ctx.createOscillator();
    this.oscB.type = 'square';
    this.oscB.frequency.value = 105;
    const sub = ctx.createOscillator();
    sub.type = 'triangle';
    sub.frequency.value = 35;
    const subGain = ctx.createGain();
    subGain.gain.value = 0.55;
    this.oscA.connect(this.filter);
    this.oscB.connect(this.filter);
    sub.connect(subGain).connect(this.filter);
    this.oscA.start(); this.oscB.start(); sub.start();

    // tyre scrub: filtered noise, opened by lateral slip
    const slip = ctx.createBufferSource();
    slip.buffer = this.noiseBuffer;
    slip.loop = true;
    const slipFilter = ctx.createBiquadFilter();
    slipFilter.type = 'bandpass';
    slipFilter.frequency.value = 1800;
    slipFilter.Q.value = 1.1;
    this.slipGain = ctx.createGain();
    this.slipGain.gain.value = 0;
    slip.connect(slipFilter).connect(this.slipGain).connect(this.master);
    slip.start();

    // wind rush
    const wind = ctx.createBufferSource();
    wind.buffer = this.noiseBuffer;
    wind.loop = true;
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'lowpass';
    windFilter.frequency.value = 620;
    this.windGain = ctx.createGain();
    this.windGain.gain.value = 0;
    wind.connect(windFilter).connect(this.windGain).connect(this.master);
    wind.start();

    this.ctx.resume();
  }

  makeNoise(seconds) {
    const ctx = this.ctx;
    const len = Math.floor(ctx.sampleRate * seconds);
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02;
      data[i] = last * 3.5;
    }
    return buffer;
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.master) this.master.gain.setTargetAtTime(muted ? 0 : 0.42, this.ctx.currentTime, 0.05);
  }

  impact(power = 1) {
    if (!this.started || this.muted) return;
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420 + Math.random() * 500;
    const gain = ctx.createGain();
    const t = ctx.currentTime;
    gain.gain.setValueAtTime(Math.min(0.9, 0.16 + power * 0.28), t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22 + power * 0.18);
    src.connect(filter).connect(gain).connect(this.master);
    src.start(t);
    src.stop(t + 0.5);
  }

  beep(freq = 440, dur = 0.16, gain = 0.18) {
    if (!this.started || this.muted) return;
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    o.type = 'square';
    o.frequency.value = freq;
    const g = ctx.createGain();
    const t = ctx.currentTime;
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.master);
    o.start(t); o.stop(t + dur);
  }

  update(dt, vehicle) {
    if (!this.started) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const rpm = this.muted ? 0.2 : Math.max(0.15, vehicle?.rpm ?? 0.2);
    const load = vehicle ? Math.min(1, Math.abs(vehicle.throttle) + 0.2) : 0;
    const speed = vehicle ? Math.abs(vehicle.speedForward) : 0;
    const slip = vehicle ? Math.min(1, Math.abs(vehicle.speedLateral) / 14) : 0;
    this.oscA.frequency.setTargetAtTime(54 + rpm * 210, t, 0.05);
    this.oscB.frequency.setTargetAtTime(82 + rpm * 315, t, 0.05);
    this.filter.frequency.setTargetAtTime(430 + rpm * 2400, t, 0.06);
    this.engineGain.gain.setTargetAtTime(this.muted ? 0 : 0.035 + load * 0.075 + rpm * 0.03, t, 0.08);
    this.slipGain.gain.setTargetAtTime(this.muted ? 0 : slip * 0.14 + (vehicle?.offroad ? 0.02 : 0), t, 0.07);
    this.windGain.gain.setTargetAtTime(this.muted ? 0 : Math.min(0.09, speed / 90 * 0.08), t, 0.15);
  }
}
