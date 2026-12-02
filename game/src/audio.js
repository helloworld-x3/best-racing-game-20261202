// audio.js — all sound is synthesised with WebAudio, so the game ships
// no audio files: a two-oscillator engine hum whose pitch follows speed,
// a filtered noise loop for skids, short beeps for the countdown and a
// little rising fanfare at the finish. Everything is guarded, so the game
// plays silently (and fine) where audio is unavailable or not yet allowed.

export function createSound() {
  let context = null;
  let engineOsc = null;
  let engineOsc2 = null;
  let engineGain = null;
  let skidGain = null;
  let skidSource = null;
  let enabled = false;

  function ensureContext() {
    if (context) return true;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return false;
      context = new AudioContext();
      engineGain = context.createGain();
      engineGain.gain.value = 0;
      engineGain.connect(context.destination);
      engineOsc = context.createOscillator();
      engineOsc.type = 'sawtooth';
      engineOsc.frequency.value = 60;
      engineOsc.connect(engineGain);
      engineOsc2 = context.createOscillator();
      engineOsc2.type = 'square';
      engineOsc2.frequency.value = 30;
      const osc2Gain = context.createGain();
      osc2Gain.gain.value = 0.4;
      engineOsc2.connect(osc2Gain);
      osc2Gain.connect(engineGain);
      engineOsc.start();
      engineOsc2.start();
      // Skid noise: a looping white-noise buffer through a band-pass.
      const buffer = context.createBuffer(1, context.sampleRate, context.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      skidSource = context.createBufferSource();
      skidSource.buffer = buffer;
      skidSource.loop = true;
      const filter = context.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 900;
      skidGain = context.createGain();
      skidGain.gain.value = 0;
      skidSource.connect(filter);
      filter.connect(skidGain);
      skidGain.connect(context.destination);
      skidSource.start();
      return true;
    } catch {
      return false;
    }
  }

  /** Call from a user gesture (first key press) to unlock audio. */
  function unlock() {
    if (!ensureContext()) return;
    if (context.state === 'suspended') void context.resume();
    enabled = true;
  }

  function setEngine(speed, topSpeed, drifting) {
    if (!enabled || !context) return;
    const ratio = Math.max(0, Math.min(1, Math.abs(speed) / topSpeed));
    const t = context.currentTime;
    // A rising pitch with a little vibrato at the top end, so the engine
    // feels like it is working rather than just getting louder.
    const wobble = Math.sin(t * 31) * ratio * 4;
    engineOsc.frequency.setTargetAtTime(55 + ratio * 165 + wobble, t, 0.08);
    engineOsc2.frequency.setTargetAtTime(28 + ratio * 82, t, 0.08);
    engineGain.gain.setTargetAtTime(0.02 + ratio * 0.05, t, 0.1);
    if (skidGain) skidGain.gain.setTargetAtTime(drifting ? 0.05 : 0, t, 0.06);
  }

  function beep(frequency, seconds) {
    if (!enabled || !context) return;
    try {
      const osc = context.createOscillator();
      const gain = context.createGain();
      osc.type = 'sine';
      osc.frequency.value = frequency;
      gain.gain.setValueAtTime(0.16, context.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + seconds);
      osc.connect(gain);
      gain.connect(context.destination);
      osc.start();
      osc.stop(context.currentTime + seconds + 0.02);
    } catch {
      // A beep is garnish; never let it break the race.
    }
  }

  function fanfare() {
    if (!enabled) return;
    const notes = [523, 659, 784, 1047];
    notes.forEach((freq, i) => {
      setTimeout(() => beep(freq, 0.22), i * 130);
    });
  }

  return { unlock, setEngine, beep, fanfare };
}
