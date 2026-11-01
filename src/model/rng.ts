export function hashSeed(seed: string | number): number {
  let h = 0x9e3779b9;
  for (const char of String(seed)) {
    h = Math.imul(h ^ char.charCodeAt(0), 0x85ebca6b);
    h ^= h >>> 13;
  }
  return h >>> 0;
}

export class Rng {
  private state: number;
  constructor(seed: string | number = "kinetic-relay") {
    const initial = hashSeed(seed);
    this.state = initial || 0x6d2b79f5;
  }
  next(): number {
    let x = this.state;
    x ^= (x << 13) >>> 0;
    x ^= x >>> 17;
    x ^= (x << 5) >>> 0;
    this.state = x >>> 0;
    return this.state / 0x100000000;
  }
  getState(): number {
    return this.state;
  }
  setState(state: number): void {
    this.state = state >>> 0;
  }
}
