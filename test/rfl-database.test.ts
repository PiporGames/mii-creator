import { test } from "node:test";
import assert from "node:assert/strict";
import Mii from "../src/class/MiiData";
import { RflDatabase } from "../src/class/RflDatabase";
import { crc16 } from "../src/class/struct/RFLStoreData";

function fixture(raw: Uint8Array) {
  const bytes = new Uint8Array(779968);
  bytes.set(new TextEncoder().encode("RNOD"));
  bytes.set(new TextEncoder().encode("RNHD"), 0x1d00);
  bytes.set(raw, 4);
  bytes[0x1d20] = 12;
  bytes[0x1f1e0] = 53;
  new DataView(bytes.buffer).setUint16(0x1f1de, crc16(bytes.subarray(0, 0x1f1de)));
  return bytes;
}

test("edit, export, delete and reimport a slot without rewriting unrelated bytes", () => {
  const raw = new Mii().export("rcd");
  raw[67] = 115; // Old data after the terminator in the creator field.
  const bytes = fixture(raw);
  const db = new RflDatabase(bytes);
  const mii = new Mii(db.record(0));
  assert.deepEqual(mii.export("rcd"), raw);
  assert.equal(db.update(0, raw), db);
  mii.nickname = "Edited";
  const edited = db.update(0, mii.export("rcd"));
  assert.equal(edited.record(0)[67], 115);
  assert.equal(edited.list()[0].name, "Edited");
  assert.deepEqual(edited.bytes.subarray(78, 0x1f1de), bytes.subarray(78, 0x1f1de));
  assert.deepEqual(edited.bytes.subarray(0x1f1e0), bytes.subarray(0x1f1e0));
  assert.deepEqual(edited.findImportSlot(raw), { slot: 0, conflict: true });
  const removed = edited.update(0);
  assert.equal(removed.list().length, 0);
  assert.deepEqual(removed.update(removed.findImportSlot(raw).slot, raw).bytes, bytes);
  bytes[20] ^= 1;
  assert.throws(() => new RflDatabase(bytes), /invalid-db/);
});

test("import a Wii database without replacing existing IDs or touching the source", () => {
  const raw = new Mii().export("rcd");
  const target = new RflDatabase(fixture(raw));
  const collision = new Mii(raw);
  collision.nickname = "Collision";
  const added = raw.slice();
  added[31] ^= 1;
  added[0] |= 0x80;
  const source = new RflDatabase(fixture(collision.export("rcd"))).update(20, added);
  const result = target.mergeFrom(source);
  assert.equal(result.imported, 1);
  assert.equal(result.skipped, 1);
  assert.deepEqual(result.database.record(0), raw);
  assert.deepEqual(result.database.record(1), added);
  assert.deepEqual(result.database.bytes.subarray(0x1cec, 0x1f1de), target.bytes.subarray(0x1cec, 0x1f1de));
  assert.equal(target.list().length, 1);
  assert.equal(source.list()[0].name, "Collision");
  assert.equal(result.database.mergeFrom(source).database, result.database);
});
