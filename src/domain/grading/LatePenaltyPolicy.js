'use strict';

/*
 * STRATEGY pattern for late work: no penalty, a flat cut, or a per-day cut.
 * Assignments opt in with `latePenaltyPercent` (0 = no change in behaviour).
 */
class LatePenaltyPolicy {
  constructor(percentPerDay = 0) {
    if (new.target === LatePenaltyPolicy) throw new Error('LatePenaltyPolicy is abstract.');
    this.percentPerDay = Math.max(0, Math.min(100, Number(percentPerDay) || 0));
  }

  // eslint-disable-next-line no-unused-vars
  penaltyPercent(daysLate) { throw new Error('penaltyPercent() must be implemented.'); }

  apply(points, daysLate) {
    if (points === undefined || points === null) return points;
    const cut = Math.min(100, this.penaltyPercent(daysLate));
    return Math.max(0, Math.round(Number(points) * (1 - cut / 100) * 100) / 100);
  }
}

class NoPenalty extends LatePenaltyPolicy {
  constructor() { super(0); }
  penaltyPercent() { return 0; }
}

class FlatPenalty extends LatePenaltyPolicy {
  penaltyPercent() { return this.percentPerDay; }
}

class DailyPenalty extends LatePenaltyPolicy {
  penaltyPercent(daysLate) { return this.percentPerDay * Math.max(1, Number(daysLate) || 1); }
}

// 0% -> nothing changes; otherwise a per-day penalty.
function penaltyFor(percentPerDay) {
  const p = Number(percentPerDay) || 0;
  return p > 0 ? new DailyPenalty(p) : new NoPenalty();
}

module.exports = { LatePenaltyPolicy, NoPenalty, FlatPenalty, DailyPenalty, penaltyFor };
