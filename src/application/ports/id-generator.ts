/**
 * ID generator port (ULID/UUID).
 * Ref: PRODUCT.md Section 5.1, 10.3.
 */
export interface IdGenerator {
  nextId(): string;
}
