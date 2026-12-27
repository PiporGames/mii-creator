import _ from "../../external/ffl.js/struct-fu";

// Wii stores one texture index for both makeup and wrinkles.
export const faceTextures = [
  [0, 0], [1, 0], [6, 0], [9, 0], [0, 5], [0, 2],
  [0, 3], [0, 7], [0, 8], [10, 0], [0, 9], [0, 11]
];

export const RFLCharData = _.struct([
  _.ubit("padding0", 1),
  _.ubit("gender", 1),
  _.ubit("birthMonth", 4),
  _.ubit("birthDay", 5),
  _.ubit("favoriteColor", 4),
  _.ubit("favorite", 1),
  _.char16be("name", 0x14),

  _.uint8("height"),
  _.uint8("build"),
  _.uint32("miiId"),
  _.uint32("systemId"),

  _.ubit("faceType", 3),

  _.ubit("faceColor", 3),
  _.ubit("faceTex", 4),
  _.ubit("padding_2", 3),
  _.ubit("localonly", 1),
  _.ubit("type", 2),

  _.ubit("hairType", 7),
  _.ubit("hairColor", 3),
  _.ubit("hairFlip", 1),
  _.ubit("padding_3", 5),

  _.ubit("eyebrowType", 5),
  _.ubit("eyebrowRotate", 5),
  _.ubit("padding_4", 6),

  _.ubit("eyebrowColor", 3),
  _.ubit("eyebrowScale", 4),
  _.ubit("eyebrowY", 5),
  _.ubit("eyebrowX", 4),

  _.ubit("eyeType", 6),
  _.ubit("eyeRotate", 5),
  _.ubit("eyeY", 5),

  _.ubit("eyeColor", 3),
  _.ubit("eyeScale", 4),
  _.ubit("eyeX", 4),
  _.ubit("padding_5", 5),

  _.ubit("noseType", 4),
  _.ubit("noseScale", 4),
  _.ubit("noseY", 5),
  _.ubit("padding_6", 3),

  _.ubit("mouthType", 5),
  _.ubit("mouthColor", 2),
  _.ubit("mouthScale", 4),
  _.ubit("mouthY", 5),

  _.ubit("glassType", 4),
  _.ubit("glassColor", 3),
  _.ubit("glassScale", 4),
  _.ubit("glassY", 5),

  _.ubit("mustacheType", 2),
  _.ubit("beardType", 2),
  _.ubit("beardColor", 3),
  _.ubit("beardScale", 4),
  _.ubit("beardY", 5),

  _.ubit("moleType", 1),
  _.ubit("moleScale", 4),
  _.ubit("moleY", 5),
  _.ubit("moleX", 5),
  _.ubit("padding_8", 1),

  _.char16be("creatorName", 0x14)
]);

// Wii Channel limits are narrower than the bit fields in several places.
export const max = {
  gender: 1, birthMonth: 12, birthDay: 31, favoriteColor: 11, favorite: 1,
  height: 127, build: 127, faceType: 7, faceColor: 5, faceTex: 11, localonly: 1,
  hairType: 71, hairColor: 7, hairFlip: 1,
  eyebrowType: 23, eyebrowRotate: 11, eyebrowColor: 7, eyebrowScale: 8, eyebrowY: 18, eyebrowX: 12,
  eyeType: 47, eyeRotate: 7, eyeY: 18, eyeColor: 5, eyeScale: 7, eyeX: 12,
  noseType: 11, noseScale: 8, noseY: 18,
  mouthType: 23, mouthColor: 2, mouthScale: 8, mouthY: 18,
  glassType: 8, glassColor: 5, glassScale: 7, glassY: 20,
  mustacheType: 3, beardType: 3, beardColor: 7, beardScale: 8, beardY: 16,
  moleType: 1, moleScale: 8, moleY: 30, moleX: 16
};
export type Field = keyof typeof max;
export type Mii = Record<Field, number> & {
  name: string; creatorName: string; miiId: number; systemId: number;
};
export const monthDays = [0,31,29,31,30,31,30,31,31,30,31,30,31];

export function newMii(): Mii {
  const mii = RFLCharData.unpack(new Uint8Array(74));
  // Normal, local Mii. A synthetic console ID avoids using hardware identifiers.
  const stamp = Math.floor((Date.now() - Date.UTC(2006, 0, 1)) / 4000);
  return Object.assign(mii, {
    name: "Mii", miiId: (stamp & 0x1fffffff) + 0x80000000,
    systemId: crypto.getRandomValues(new Uint32Array(1))[0] || 1,
    height: 64, build: 64, localonly: 1, hairType: 33, hairColor: 1,
    eyebrowType: 6, eyebrowColor: 1, eyebrowScale: 4, eyebrowRotate: 6, eyebrowY: 10, eyebrowX: 2,
    eyeType: 2, eyeRotate: 4, eyeScale: 4, eyeY: 12, eyeX: 2,
    noseType: 1, noseScale: 4, noseY: 9, mouthType: 23, mouthScale: 4, mouthY: 13,
    glassScale: 4, glassY: 10, beardColor: 0, beardScale: 4, beardY: 10,
    moleScale: 4, moleX: 2, moleY: 20
  });
}

function validate(mii: Mii) {
  for (const key of Object.keys(max) as Field[]) {
    const n = mii[key];
    if (!Number.isInteger(n) || n < (key === "eyebrowY" ? 3 : 0) || n > max[key])
      throw new RangeError(key);
  }
  if ((!mii.birthMonth !== !mii.birthDay) || mii.birthDay > monthDays[mii.birthMonth])
    throw new RangeError("birthday");
  if (!mii.name.trim() || [mii.name, mii.creatorName].some(
    text => text.length > 10 || /[\u0000-\u001f\ud800-\udfff\ufffd]/.test(text)
  )) throw new RangeError("name");
}

// CRC-16/CCITT, initial value 0, stored most significant byte first.
export function crc16(bytes: Uint8Array) {
  let crc = 0;
  for (const byte of bytes) {
    crc ^= byte << 8;
    for (let bit = 0; bit < 8; bit++)
      crc = ((crc << 1) ^ (crc & 0x8000 ? 0x1021 : 0)) & 0xffff;
  }
  return crc;
}

export function exportRCD(mii: Mii) {
  validate(mii);
  return RFLCharData.pack(mii) as Uint8Array<ArrayBuffer>;
}

export function exportRSD(mii: Mii) {
  const bytes = new Uint8Array(76);
  bytes.set(exportRCD(mii));
  new DataView(bytes.buffer).setUint16(74, crc16(bytes.subarray(0, 74)));
  return bytes;
}

export function readWii(bytes: Uint8Array): Mii {
  if (bytes.length !== 74 && bytes.length !== 76) throw new RangeError("size");
  if (bytes.length === 76 && crc16(bytes) !== 0) throw new Error("CRC");
  const mii = RFLCharData.unpack(bytes);
  validate(mii);
  return mii;
}
