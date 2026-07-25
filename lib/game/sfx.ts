// Tiny WebAudio synth for game sound effects — no audio assets needed.
// All sounds are short oscillator envelopes in a retro-arcade style.
"use client";

let ctx: AudioContext | null = null;
let muted: boolean | null = null;

function audio(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!ctx) {
    try {
      ctx = new AudioContext();
    } catch {
      return null;
    }
  }
  if (ctx.state === "suspended") void ctx.resume();
  return ctx;
}

export function isMuted(): boolean {
  if (muted === null) {
    try {
      muted = localStorage.getItem("lotto:muted") === "1";
    } catch {
      muted = false;
    }
  }
  return muted;
}

export function setMuted(m: boolean) {
  muted = m;
  try {
    localStorage.setItem("lotto:muted", m ? "1" : "0");
  } catch {
    // ignore
  }
}

interface ToneOpts {
  type?: OscillatorType;
  vol?: number;
  when?: number;
  slideTo?: number;
}

function tone(freq: number, dur: number, opts: ToneOpts = {}) {
  if (isMuted()) return;
  const ac = audio();
  if (!ac) return;
  const { type = "square", vol = 0.035, when = 0, slideTo } = opts;
  const t0 = ac.currentTime + when;
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  gain.gain.setValueAtTime(vol, t0);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(gain).connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

export const sfx = {
  /** UI button press. */
  click() {
    tone(880, 0.05);
  },
  /** A player joined the room. */
  join() {
    tone(440, 0.07);
    tone(660, 0.07, { when: 0.08 });
    tone(880, 0.1, { when: 0.16 });
  },
  /** Chat message received. */
  chat() {
    tone(720, 0.05, { type: "triangle", vol: 0.03 });
  },
  /** Bet placed successfully. */
  bet() {
    tone(523, 0.07);
    tone(784, 0.14, { when: 0.08 });
  },
  /** Action rejected. */
  denied() {
    tone(180, 0.18, { type: "sawtooth", vol: 0.03, slideTo: 90 });
  },
  /** Slot rolling tick during the draw. */
  roll() {
    tone(1100 + Math.random() * 300, 0.03, { vol: 0.02 });
  },
  /** A winning number locked in on the big screen. */
  lock() {
    tone(660, 0.09);
    tone(990, 0.16, { when: 0.09 });
  },
  /** You won. */
  win() {
    const notes = [523, 659, 784, 1046, 1318];
    notes.forEach((f, i) => tone(f, 0.16, { when: i * 0.11, vol: 0.045 }));
  },
};
