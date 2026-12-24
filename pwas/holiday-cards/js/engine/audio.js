/**
 * Procedural Web Audio celesta/music-box holiday synthesizer & SFX.
 * Zero external audio assets; 100% offline.
 * © 2026 Superdooperman
 */

const NOTE_FREQ = {
  C4: 261.63, D4: 293.66, E4: 329.63, F4: 349.23, G4: 392.00, A4: 440.00, B4: 493.88,
  C5: 523.25, D5: 587.33, E5: 659.25, F5: 698.46, Fs5: 739.99, G5: 783.99, A5: 880.00, B5: 987.77,
  C6: 1046.50, D6: 1174.66, E6: 1318.51
};

// Public-domain traditional melodies arranged as [note, beats]
const MELODIES = {
  christmas: {
    tempo: 132,
    notes: [
      ["G4", 1], ["C5", 1], ["C5", 0.5], ["D5", 0.5], ["C5", 0.5], ["B4", 0.5],
      ["A4", 1], ["A4", 1], ["A4", 1], ["D5", 1], ["D5", 0.5], ["E5", 0.5], ["D5", 0.5], ["C5", 0.5],
      ["B4", 1], ["G4", 1], ["G4", 1], ["E5", 1], ["E5", 0.5], ["F5", 0.5], ["E5", 0.5], ["D5", 0.5],
      ["C5", 1], ["A4", 1], ["G4", 0.5], ["G4", 0.5], ["A4", 1], ["D5", 1], ["B4", 1], ["C5", 2]
    ]
  },
  newyear: {
    tempo: 116,
    notes: [
      ["G4", 1], ["C5", 1.5], ["C5", 0.5], ["C5", 1], ["E5", 1],
      ["D5", 1.5], ["C5", 0.5], ["D5", 1], ["E5", 1],
      ["C5", 1.5], ["C5", 0.5], ["E5", 1], ["G5", 1], ["A5", 3],
      ["A5", 1], ["G5", 1.5], ["E5", 0.5], ["E5", 1], ["C5", 1],
      ["D5", 1.5], ["C5", 0.5], ["D5", 1], ["E5", 1],
      ["C5", 1.5], ["A4", 0.5], ["A4", 1], ["G4", 1], ["C5", 3]
    ]
  }
};

export class HolidayAudio {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.muted = false;
    this.playingTheme = null;
    this.loopTimer = null;
    this.noteIndex = 0;
  }

  ensureContext() {
    if (!this.ctx && typeof window !== "undefined") {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.35;
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx && this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  isMuted() {
    return this.muted;
  }

  setMuted(muted) {
    this.muted = !!muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 0.35, this.ctx.currentTime, 0.03);
    }
    return this.muted;
  }

  toggleMute() {
    return this.setMuted(!this.muted);
  }

  playBell(freq, duration = 0.9, volume = 0.22, delay = 0) {
    const ctx = this.ensureContext();
    if (!ctx || this.muted) return;
    const now = ctx.currentTime + delay;

    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const gain = ctx.createGain();

    osc1.type = "sine";
    osc1.frequency.setValueAtTime(freq, now);
    osc2.type = "triangle";
    osc2.frequency.setValueAtTime(freq * 2, now);

    const overtoneGain = ctx.createGain();
    overtoneGain.gain.value = 0.18;

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc1.connect(gain);
    osc2.connect(overtoneGain);
    overtoneGain.connect(gain);
    gain.connect(this.masterGain);

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + duration + 0.05);
    osc2.stop(now + duration + 0.05);
  }

  playChime() {
    this.playBell(NOTE_FREQ.G5, 0.8, 0.22, 0);
    this.playBell(NOTE_FREQ.C6, 1.0, 0.20, 0.09);
    this.playBell(NOTE_FREQ.E6, 1.2, 0.16, 0.18);
  }

  playGiftOpen() {
    const notes = [NOTE_FREQ.C5, NOTE_FREQ.E5, NOTE_FREQ.G5, NOTE_FREQ.B5, NOTE_FREQ.C6, NOTE_FREQ.E6];
    notes.forEach((f, idx) => this.playBell(f, 1.1, 0.18, idx * 0.065));
  }

  playPhotoPop() {
    this.playBell(NOTE_FREQ.E5, 0.5, 0.16, 0);
    this.playBell(NOTE_FREQ.B5, 0.7, 0.16, 0.07);
  }

  playFirework() {
    const ctx = this.ensureContext();
    if (!ctx || this.muted) return;
    const now = ctx.currentTime;

    // Soft sparkly pop using filtered noise + high shimmer
    const bufferSize = Math.floor(ctx.sampleRate * 0.28);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.28));
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(1600 + Math.random() * 900, now);
    filter.Q.value = 1.8;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    noise.start(now);

    this.playBell(980 + Math.random() * 520, 0.35, 0.08, 0.02);
  }

  startMelody(themeId = "christmas") {
    this.stopMelody();
    this.ensureContext();
    this.playingTheme = MELODIES[themeId] ? themeId : "christmas";
    this.noteIndex = 0;

    const scheduleNext = () => {
      if (!this.playingTheme) return;
      const spec = MELODIES[this.playingTheme];
      const [noteName, beats] = spec.notes[this.noteIndex % spec.notes.length];
      const beatMs = (60 / spec.tempo) * 1000;
      const durMs = beats * beatMs;

      const freq = NOTE_FREQ[noteName];
      if (freq && !this.muted) {
        this.playBell(freq, Math.max(0.55, durMs / 900), 0.16, 0);
        // Gentle bass accompaniment on downbeats
        if (this.noteIndex % 4 === 0) {
          this.playBell(freq * 0.5, 1.3, 0.09, 0);
        }
      }
      this.noteIndex++;
      this.loopTimer = setTimeout(scheduleNext, durMs);
    };

    scheduleNext();
  }

  stopMelody() {
    this.playingTheme = null;
    if (this.loopTimer) {
      clearTimeout(this.loopTimer);
      this.loopTimer = null;
    }
  }
}
