// Sound, synthesized live with WebAudio — no audio files, no network.
// A soft thud when things land hard, a wooden snap when a link breaks, a
// little pop when a part is placed. Everything is quiet until the player
// first interacts, which is also when the AudioContext is allowed to start.

export class Sound {
  constructor() {
    this.context = null;
    this.muted = false;
    this.lastThud = 0;
  }

  /** Create the context on first user gesture; safe to call any time. */
  ensure() {
    if (this.context) {
      if (this.context.state === 'suspended') void this.context.resume();
      return;
    }
    try {
      const AudioContext = window.AudioContext ?? window.webkitAudioContext;
      if (!AudioContext) return;
      this.context = new AudioContext();
    } catch {
      this.context = null;
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }

  /** A short burst of filtered noise: the heavier the impact, the louder. */
  thud(mag) {
    if (this.muted || !this.context) return;
    const now = performance.now();
    if (now - this.lastThud < 70) return; // never machine-gun the speaker
    this.lastThud = now;
    const ctx = this.context;
    const duration = 0.09 + mag * 0.08;
    const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * duration), ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
    }
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 240 + mag * 420;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.12 + mag * 0.25, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
    source.connect(filter).connect(gain).connect(ctx.destination);
    source.start();
  }

  /** A woody crack: a quick high blip plus a noise snap. */
  snap(mag) {
    if (this.muted || !this.context) return;
    const ctx = this.context;
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(620, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(140, ctx.currentTime + 0.09);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.10 + mag * 0.12, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.1);
    osc.connect(gain).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.11);
    this.thud(mag * 0.5);
  }

  /** A tiny placement pop. */
  pop() {
    if (this.muted || !this.context) return;
    const ctx = this.context;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(760, ctx.currentTime + 0.06);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.07);
    osc.connect(gain).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.08);
  }

  /** A soft UI click. */
  click() {
    if (this.muted || !this.context) return;
    const ctx = this.context;
    const osc = ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.value = 880;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.04, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.04);
    osc.connect(gain).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.05);
  }
}
