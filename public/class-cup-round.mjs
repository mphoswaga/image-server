export const duration = 120000;
export const goal = 90000;

export function result(ms, manual, length = duration) {
  return {
    ms,
    manual,
    chambers: Math.floor(ms / 30000),
    reached: ms >= (length * goal) / duration,
  };
}

// Levels are relative RMS units. Smooth in real time, independently of frame rate.
export class Round {
  constructor(start, target, manual = false, length = duration) {
    this.length = length;
    this.start = this.last = start;
    this.target = target;
    this.manual = manual;
    this.remainingUs = this.length * 1000;
    this.earnedUs = 0;
    this.disconnect();
  }

  get remaining() {
    return this.remainingUs / 1000;
  }
  get earned() {
    return this.earnedUs / 1000;
  }

  disconnect() {
    this.level = null;
    this.state = 'waiting';
    this.candidate = null;
    this.since = null;
  }

  sample(now, input) {
    if (!this.remaining || now < this.last) return;
    const gap = now - this.last;
    // Subtract integer timestamps so fractional frames cannot turn 120s
    // into 119.999999s and cost a class its fourth chamber.
    const elapsedUs = Math.round((now - this.start) * 1000);
    const remainingUs = Math.max(0, this.length * 1000 - elapsedUs);
    const dtUs = this.remainingUs - remainingUs;
    this.last = now;
    this.remainingUs = remainingUs;

    // Never interpolate across a stalled frame, muted device or hidden tab.
    if (gap > 300 || !Number.isFinite(input)) this.disconnect();
    if (!Number.isFinite(input)) return;
    if (this.level === null) {
      this.level = input;
      this.state = this.classify();
      return;
    }

    if (this.manual) {
      // Manual input describes the interval starting at the button press.
      if (this.state === 'lit') this.earnedUs += dtUs;
      this.state = input ? 'out' : 'lit';
      return;
    }

    this.level += (input - this.level) * (1 - Math.exp(-dtUs / 180000));
    const next = this.classify();
    if (next !== this.candidate) {
      this.candidate = next;
      this.since = now;
    }
    // Account up to the transition, including the grace period.
    if (this.state === 'lit') this.earnedUs += dtUs;
    if (now - this.since >= 600) this.state = next;
  }

  classify() {
    const ratio = this.level / this.target;
    if (ratio >= (this.state === 'out' ? 1.8 : 2)) return 'out';
    return ratio >= (this.state === 'lit' ? 1 : 0.9) ? 'dim' : 'lit';
  }
}
