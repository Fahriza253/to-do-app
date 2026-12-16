import type { IdGenerator } from '../../application/index.ts';

/**
 * Dependency-free monotonic ULID generator using Crockford Base32.
 * Ref: PRODUCT.md Section 5.1, 10.3.
 */
const ENCODING = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

export class UlidGenerator implements IdGenerator {
  private lastTime = 0;
  private readonly lastRandom = new Uint8Array(10);

  nextId(): string {
    const now = Date.now();
    if (now > this.lastTime) {
      this.lastTime = now;
      crypto.getRandomValues(this.lastRandom);
    } else {
      // Increment 80-bit random component monotonically within the same millisecond
      for (let i = 9; i >= 0; i--) {
        const current = this.lastRandom[i] ?? 0;
        if (current < 255) {
          this.lastRandom[i] = current + 1;
          break;
        }
        this.lastRandom[i] = 0;
      }
    }

    return `${encodeTime(this.lastTime)}${encodeRandom(this.lastRandom)}`;
  }
}

function encodeTime(time: number): string {
  let t = time;
  const chars = new Array<string>(10);
  for (let i = 9; i >= 0; i--) {
    const mod = t % 32;
    chars[i] = ENCODING.charAt(mod);
    t = Math.floor(t / 32);
  }
  return chars.join('');
}

function encodeRandom(bytes: Uint8Array): string {
  // 80 bits -> 16 Base32 chars (5 bits each)
  const chars: string[] = [];
  let buffer = 0;
  let bits = 0;
  for (let i = 0; i < bytes.length; i++) {
    buffer = (buffer << 8) | (bytes[i] ?? 0);
    bits += 8;
    while (bits >= 5) {
      bits -= 5;
      chars.push(ENCODING.charAt((buffer >>> bits) & 31));
    }
  }
  return chars.join('');
}
