'use strict';

/*
 * STRATEGY pattern: a class can be graded with points, percent, letter grades
 * or pass/fail. Each scheme implements the same interface, so callers can swap
 * them at runtime (see schemeFor()).
 */
class GradingScheme {
  constructor(pointsPossible = 100) {
    if (new.target === GradingScheme) throw new Error('GradingScheme is abstract.');
    this.pointsPossible = Math.max(0, Number(pointsPossible) || 0);
  }

  percent(points) {
    if (!this.pointsPossible || points === undefined || points === null) return null;
    return Math.round((Number(points) / this.pointsPossible) * 1000) / 10;
  }

  // eslint-disable-next-line no-unused-vars
  label(points) { throw new Error('label() must be implemented by a concrete scheme.'); }
}

class PointsScheme extends GradingScheme {
  label(points) { return `${points === undefined || points === null ? '-' : points}/${this.pointsPossible}`; }
}

class PercentScheme extends GradingScheme {
  label(points) {
    const p = this.percent(points);
    return p === null ? '·' : `${p}%`;
  }
}

class LetterScheme extends GradingScheme {
  label(points) {
    const p = this.percent(points) ?? 0;
    if (p >= 90) return 'A';
    if (p >= 80) return 'B';
    if (p >= 70) return 'C';
    if (p >= 60) return 'D';
    return 'F';
  }
}

class PassFailScheme extends GradingScheme {
  label(points) {
    const p = this.percent(points) ?? 0;
    return p >= 60 ? 'Pass' : 'Fail';
  }
}

// Pick the strategy for a class scale: 'points' | 'percent' | 'letter' | 'pass_fail'.
function schemeFor(scale, pointsPossible = 100) {
  switch (String(scale || 'points')) {
    case 'percent': return new PercentScheme(pointsPossible);
    case 'letter': return new LetterScheme(pointsPossible);
    case 'pass_fail': return new PassFailScheme(pointsPossible);
    default: return new PointsScheme(pointsPossible);
  }
}

module.exports = { GradingScheme, PointsScheme, PercentScheme, LetterScheme, PassFailScheme, schemeFor };
