import { crc16, readWii } from "./struct/RFLStoreData";

const slots = 100;
const size = 74;
const checksum = 0x1f1de;
const offset = (slot: number) => 4 + slot * size;
const matches = (a: Uint8Array, b: Uint8Array) =>
  a.length === b.length && a.every((byte, i) => byte === b[i]);

export class RflDatabase {
  readonly bytes: Uint8Array<ArrayBuffer>;

  constructor(bytes: Uint8Array) {
    const ascii = new TextDecoder();
    if (bytes.length < checksum + 2 ||
        ascii.decode(bytes.subarray(0, 4)) !== "RNOD" ||
        ascii.decode(bytes.subarray(0x1d00, 0x1d04)) !== "RNHD" ||
        crc16(bytes.subarray(0, checksum + 2)) !== 0) throw new Error("invalid-db");
    this.bytes = bytes.slice();
  }

  record(slot: number) {
    if (!Number.isInteger(slot) || slot < 0 || slot >= slots) throw new RangeError("slot");
    return this.bytes.slice(offset(slot), offset(slot) + size);
  }

  list() {
    const entries = [];
    for (let slot = 0; slot < slots; slot++) {
      const raw = this.record(slot);
      if (!raw.some(Boolean)) continue;
      try {
        const mii = readWii(raw);
        const valid = raw.subarray(24, 32).some(Boolean);
        entries.push({ slot, name: mii.name, valid });
      } catch {
        entries.push({ slot, name: "", valid: false });
      }
    }
    return entries;
  }

  update(slot: number, raw?: Uint8Array) {
    const original = this.record(slot);
    if (raw) {
      readWii(raw);
      if (raw.length !== size || !raw.subarray(24, 32).some(Boolean))
        throw new Error("invalid-mii");
      if (original.some(Boolean) && !matches(original.subarray(24, 32), raw.subarray(24, 32)))
        throw new Error("different-id");
      if (matches(original, raw)) return this;
    } else if (!original.some(Boolean)) return this;
    const bytes = this.bytes.slice();
    bytes.set(raw ?? new Uint8Array(size), offset(slot));
    return this.withChecksum(bytes);
  }

  private withChecksum(bytes: Uint8Array<ArrayBuffer>) {
    new DataView(bytes.buffer).setUint16(checksum, crc16(bytes.subarray(0, checksum)));
    return new RflDatabase(bytes);
  }

  mergeFrom(source: RflDatabase) {
    const bytes = this.bytes.slice();
    let imported = 0;
    let skipped = 0;
    for (const entry of source.list()) {
      if (!entry.valid) {
        skipped++;
        continue;
      }
      const raw = source.record(entry.slot);
      const { slot } = this.findImportSlot(raw, bytes);
      const start = offset(slot);
      if (bytes.subarray(start, start + size).some(Boolean)) {
        skipped++;
        continue;
      }
      bytes.set(raw, start);
      imported++;
    }
    return { database: imported ? this.withChecksum(bytes) : this, imported, skipped };
  }

  findImportSlot(raw: Uint8Array, bytes = this.bytes) {
    let free = -1;
    for (let slot = 0; slot < slots; slot++) {
      const existing = bytes.subarray(offset(slot), offset(slot) + size);
      if (!existing.some(Boolean)) {
        if (free === -1) free = slot;
      } else if (matches(existing.subarray(24, 32), raw.subarray(24, 32))) {
        return { slot, conflict: !matches(existing, raw) };
      }
    }
    if (free === -1) throw new Error("full");
    return { slot: free, conflict: false };
  }
}
