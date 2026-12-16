"use client";

/**
 * Synthesises a gentle yet urgent repeating two-tone chime via the Web Audio API.
 * Repeats every ~1.25 seconds until stop() is explicitly called.
 */
export class PulseAlarmAudio {
  private audioCtx: AudioContext | null = null;
  private intervalId: ReturnType<typeof setInterval> | null = null;
  private active = false;

  public isPlaying(): boolean {
    return this.active;
  }

  public isSuspended(): boolean {
    return Boolean(this.active && (!this.audioCtx || this.audioCtx.state === "suspended"));
  }

  public unlock(): void {
    if (typeof window === "undefined") return;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;

    if (!this.audioCtx) {
      this.audioCtx = new AudioCtx();
    }
    if (this.audioCtx.state === "suspended") {
      void this.audioCtx.resume().catch(() => {});
    }
  }

  public async resumeAudio(): Promise<boolean> {
    this.unlock();
    if (!this.audioCtx) return false;
    if (this.audioCtx.state === "suspended") {
      try {
        await this.audioCtx.resume();
      } catch {
        return false;
      }
    }
    const running = this.audioCtx.state === "running";
    if (running && this.active) {
      this.playTwoToneChime();
    }
    return running;
  }

  public start(): void {
    if (typeof window === "undefined") return;
    this.unlock();
    if (this.active) return;
    this.active = true;
    this.playTwoToneChime();
    this.intervalId = setInterval(() => {
      if (this.active) {
        this.playTwoToneChime();
      }
    }, 1250);
  }

  public stop(): void {
    this.active = false;
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
  }

  private playTwoToneChime(): void {
    if (!this.audioCtx) return;
    const schedulePair = () => {
      if (!this.audioCtx || !this.active) return;
      const now = this.audioCtx.currentTime;
      this.scheduleTone(587.33, now, 0.22, 0.16); // D5
      this.scheduleTone(880.0, now + 0.25, 0.3, 0.18); // A5
    };

    if (this.audioCtx.state === "suspended") {
      void this.audioCtx
        .resume()
        .then(schedulePair)
        .catch(() => {});
      return;
    }

    schedulePair();
  }

  private scheduleTone(
    frequency: number,
    startTime: number,
    duration: number,
    peakGain: number
  ): void {
    if (!this.audioCtx) return;
    const oscillator = this.audioCtx.createOscillator();
    const gainNode = this.audioCtx.createGain();

    oscillator.type = "sine";
    oscillator.frequency.setValueAtTime(frequency, startTime);

    gainNode.gain.setValueAtTime(0.0001, startTime);
    gainNode.gain.exponentialRampToValueAtTime(peakGain, startTime + 0.03);
    gainNode.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    oscillator.connect(gainNode);
    gainNode.connect(this.audioCtx.destination);

    oscillator.start(startTime);
    oscillator.stop(startTime + duration + 0.02);
  }
}

declare global {
  var __pulsepassSharedAlarmAudio: PulseAlarmAudio | undefined;
}

/**
 * Module/window singleton so the repeating alarm chime continues uninterrupted
 * when navigating between Patient View (/) and Doctor View (/doctor) in the same tab.
 */
export function getSharedAlarmAudio(): PulseAlarmAudio {
  if (typeof window === "undefined") {
    return new PulseAlarmAudio();
  }
  if (!window.__pulsepassSharedAlarmAudio) {
    window.__pulsepassSharedAlarmAudio = new PulseAlarmAudio();
  }
  return window.__pulsepassSharedAlarmAudio;
}
