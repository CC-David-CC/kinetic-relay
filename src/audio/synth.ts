export class SynthAudio {
  private context: AudioContext | null = null;
  private muted = true;
  private volume = 0.3;
  unlock(): void {
    this.context ??= new AudioContext();
    void this.context.resume();
  }
  setMuted(muted: boolean): void {
    this.muted = muted;
  }
  setVolume(volume: number): void {
    this.volume = Math.max(0, Math.min(1, volume));
  }
  private beep(frequency: number, duration: number, type: OscillatorType, offset: number): void {
    if (this.muted || this.volume <= 0 || !this.context) return;
    const now = this.context.currentTime + offset;
    const oscillator = this.context.createOscillator();
    const gain = this.context.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(this.volume * 0.12, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration / 1000);
    oscillator.connect(gain).connect(this.context.destination);
    oscillator.start(now);
    oscillator.stop(now + duration / 1000 + 0.01);
  }
  tone(frequency: number, duration = 70, type: OscillatorType = "sine"): void {
    this.beep(frequency, duration, type, 0);
  }
  checkpoint(): void {
    this.tone(540, 60, "triangle");
  }
  ring(): void {
    this.beep(880, 220, "sine", 0);
    this.beep(660, 180, "sine", 0.11);
  }
  dispose(): void {
    const context = this.context;
    this.context = null;
    if (context) void context.close();
  }
}
