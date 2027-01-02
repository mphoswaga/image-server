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
    if(manual){this.pausedUs=0;this.state='lit';this.level=0;}
  }

  get remaining() {
    return this.remainingUs / 1000;
  }
  get earned() {
    return this.earnedUs / 1000;
  }

  disconnect() {
    this.quietSince = null;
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

    // Practice follows the stopwatch minus explicit pauses. Missing mic
    // samples and background callback delays cannot change its state.
    if (this.manual) {
      if (this.state==='out') this.pausedUs+=dtUs;
      this.earnedUs=this.length*1000-this.remainingUs-this.pausedUs;
      if (Number.isFinite(input)) {
        this.level=input;
        this.state=input?'out':'lit';
      }
      return;
    }
    if (gap > 300 || !Number.isFinite(input)) this.disconnect();
    if (!Number.isFinite(input)) return;
    if (this.level === null) {
      this.level = input;
      this.state = this.classify();
      if (this.state === 'out') this.sleeping = true;
      if (this.state !== 'lit') this.recovering = true;
      else if (this.recovering) {
        this.state = 'rest';
        this.quietSince = now;
      }
      return;
    }

    this.level += (input - this.level) * (1 - Math.exp(-dtUs / 180000));
    if (this.recovering) {
      // Require a continuous spell below the displayed target. Missing samples
      // invalidate the spell, but never clear a confirmed noise interruption.
      if (this.level < this.target) {
        this.sleeping = true;
        this.quietSince ??= now;
        if (now - this.quietSince >= 15000) {
          this.candidate = null;
          this.sleeping = false;
          this.recovering = false;
          this.quietSince = null;
          this.state = 'lit';
        } else this.state = 'rest';
      } else {
        this.quietSince = null;
        this.state = this.classify();
        if (this.state === 'out') this.sleeping = true;
      }
      return;
    }
    const next = this.classify();
    if (next !== this.candidate) {
      this.candidate = next;
      this.since = now;
    }
    // Account up to the transition, including the grace period.
    if (this.state === 'lit') this.earnedUs += dtUs;
    if (now - this.since >= 600) {
      this.state = next;
      if (next === 'out') this.sleeping = true;
      this.recovering = next !== 'lit';
    }
  }

  get wakeIn() {
    return this.quietSince == null ? 0 : Math.ceil((15000 - this.last + this.quietSince) / 1000);
  }

  classify() {
    const ratio = this.level / this.target;
    if (ratio >= (this.state === 'out' ? 1.8 : 2)) return 'out';
    return ratio >= 1 ? 'dim' : 'lit';
  }
}
