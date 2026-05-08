export class AudioManager {
  constructor(settings) {
    this.settings = settings;
    this.context = null;
    this.masterGain = null;
    this.musicGain = null;
    this.fxGain = null;
    this.ambientInterval = 0;
    this.combatPulse = 0;
    this.inCombat = false;
  }

  async unlock() {
    if (!this.context) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      this.context = new AudioCtx();
      this.masterGain = this.context.createGain();
      this.musicGain = this.context.createGain();
      this.fxGain = this.context.createGain();
      this.masterGain.gain.value = this.settings.volume;
      this.musicGain.gain.value = 0.24;
      this.fxGain.gain.value = 0.35;
      this.musicGain.connect(this.masterGain);
      this.fxGain.connect(this.masterGain);
      this.masterGain.connect(this.context.destination);
    }
    if (this.context.state === 'suspended') {
      await this.context.resume();
    }
  }

  update(dt) {
    if (!this.context) return;
    this.ambientInterval -= dt;
    this.combatPulse -= dt;

    if (this.ambientInterval <= 0) {
      this.playTone(this.inCombat ? 110 : 180, 0.35, 'triangle', this.musicGain, 0.03);
      if (!this.inCombat) this.playTone(240, 0.55, 'sine', this.musicGain, 0.018);
      this.ambientInterval = this.inCombat ? 0.65 : 1.25;
    }

    if (this.inCombat && this.combatPulse <= 0) {
      this.playTone(65, 0.16, 'square', this.musicGain, 0.045);
      this.combatPulse = 0.32;
    }
  }

  setCombat(active) {
    this.inCombat = active;
  }

  setVolume(volume) {
    this.settings.volume = volume;
    if (this.masterGain) this.masterGain.gain.value = volume;
  }

  playAttack(formId) {
    const base = formId === 'power' ? 90 : formId === 'speed' ? 240 : 160;
    this.playTone(base, 0.12, 'sawtooth', this.fxGain, 0.05);
  }

  playHit() {
    this.playNoise(0.08, 0.035);
  }

  playTransform(formId) {
    const start = formId === 'power' ? 80 : formId === 'stealth' ? 190 : 320;
    this.playSweep(start, start * 2.4, 0.32);
  }

  playAbility(formId) {
    const tone = formId === 'speed' ? 430 : formId === 'power' ? 65 : 250;
    this.playTone(tone, 0.18, 'triangle', this.fxGain, 0.07);
  }

  playUi(confirm = true) {
    this.playTone(confirm ? 520 : 220, 0.08, 'square', this.fxGain, 0.03);
  }

  playDamage() {
    this.playTone(120, 0.14, 'sawtooth', this.fxGain, 0.06);
  }

  playMission() {
    this.playSweep(260, 520, 0.26);
  }

  playTone(frequency, duration, type, destination, gainAmount) {
    if (!this.context) return;
    const osc = this.context.createOscillator();
    const gain = this.context.createGain();
    osc.type = type;
    osc.frequency.value = frequency;
    gain.gain.setValueAtTime(gainAmount, this.context.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, this.context.currentTime + duration);
    osc.connect(gain);
    gain.connect(destination);
    osc.start();
    osc.stop(this.context.currentTime + duration);
  }

  playSweep(start, end, duration) {
    if (!this.context) return;
    const osc = this.context.createOscillator();
    const gain = this.context.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(start, this.context.currentTime);
    osc.frequency.exponentialRampToValueAtTime(end, this.context.currentTime + duration);
    gain.gain.setValueAtTime(0.06, this.context.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, this.context.currentTime + duration);
    osc.connect(gain);
    gain.connect(this.fxGain);
    osc.start();
    osc.stop(this.context.currentTime + duration);
  }

  playNoise(duration, gainAmount) {
    if (!this.context) return;
    const buffer = this.context.createBuffer(1, this.context.sampleRate * duration, this.context.sampleRate);
    const channel = buffer.getChannelData(0);
    for (let i = 0; i < channel.length; i += 1) {
      channel[i] = (Math.random() * 2 - 1) * (1 - i / channel.length);
    }
    const source = this.context.createBufferSource();
    const gain = this.context.createGain();
    source.buffer = buffer;
    gain.gain.value = gainAmount;
    gain.gain.exponentialRampToValueAtTime(0.0001, this.context.currentTime + duration);
    source.connect(gain);
    gain.connect(this.fxGain);
    source.start();
  }
}
