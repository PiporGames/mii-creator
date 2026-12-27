import { test } from "node:test";
import assert from "node:assert/strict";
import Mii from "../src/class/MiiData.ts";
import { exportRSD, newMii, readWii, max } from "../src/class/struct/RFLStoreData.ts";

// HEYimHeroic/MiiDataFiles: Wii/Bejeweled 2 (WiiWare)/RFL-1_Sophie/sample1.rsd
const sample = new Uint8Array(Buffer.from(
  "c0040053006f0070006800690065000000000000000042112000000000000000408e7e50518028b21c8d08480350b08e008b028a250500000000000000000000000000000000000000003cf1", "hex"
));

test("Wii RCD and RSD reproduce the reference including flags, ID and CRC", () => {
  for (const size of [74, 76]) {
    const mii = readWii(sample.slice(0, size));
    assert.equal(mii.name, "Sophie");
    assert.equal(mii.hairType, 63);
    assert.equal(mii.noseType, 0);
    assert.equal(mii.noseScale, 3);
    assert.deepEqual(exportRSD(mii), sample);
  }
});

test("Wii limits, UTF-16BE, and independent nose shape and scale", () => {
  const mii = { ...newMii(), ...max, name: "Ñあ12345678", creatorName: "Álex", noseScale: 2 };
  const bytes = exportRSD(mii);
  assert.equal(bytes.length, 76);
  assert.deepEqual([...bytes.slice(2, 6)], [0, 209, 0x30, 0x42]);
  assert.equal(bytes[44], 0xb2);
  assert.equal(bytes[24] >> 5, 4);
  assert.deepEqual(readWii(bytes), mii);
});

test("the editor preserves Wii flags, palettes, textures and IDs across edits", () => {
  for (const size of [74, 76]) {
    const mii = new Mii(sample.slice(0, size));
    assert.deepEqual(mii.export("rsd"), sample);
    mii.nickname = "Sofía";
    assert.deepEqual(readWii(mii.export("rsd")), { ...readWii(sample), name: "Sofía" });
  }
  for (let i = 0; i < 12; i++) {
    const bytes = exportRSD({ ...newMii(), ...max, faceTex: i, hairColor: i % 8,
      eyeColor: i % 6, mouthColor: i % 3, glassColor: i % 6 });
    assert.deepEqual(new Mii(bytes).export("rsd"), bytes);
  }
});

test("reject invalid Wii values, truncation and damaged files", () => {
  const mii = newMii();
  for (const bad of [{ hairType: 72 }, { eyeScale: 8 }, { faceTex: 12 }, { name: "12345678901" },
    { creatorName: "\0" }, { name: " " }, { birthMonth: 2, birthDay: 30 }])
    assert.throws(() => exportRSD({ ...mii, ...bad }));
  const bytes = exportRSD(mii);
  bytes[10] ^= 1;
  assert.throws(() => readWii(bytes), /CRC/);
  assert.throws(() => readWii(bytes.slice(0, 75)));
});
