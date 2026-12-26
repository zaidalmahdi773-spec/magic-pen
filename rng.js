// Deterministic seeded random number generator (mulberry32).
class Rng {
  constructor(seed = 0) {
    this.state = Number(seed) >>> 0;
  }

  next() {
    this.state = (this.state + 0x6d2b79f5) >>> 0;
    let t = this.state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  int(n) {
    const limit = Number(n);
    if (!Number.isFinite(limit) || limit <= 0) return 0;
    return Math.floor(this.next() * limit);
  }

  range(a, b) {
    return a + (b - a) * this.next();
  }

  pick(array) {
    if (!Array.isArray(array) || array.length === 0) return undefined;
    return array[this.int(array.length)];
  }

  chance(p) {
    return this.next() < p;
  }

  getState() {
    return this.state >>> 0;
  }

  setState(state) {
    this.state = Number(state) >>> 0;
  }

  static fromState(state) {
    const rng = new Rng(0);
    rng.setState(state);
    return rng;
  }
}
