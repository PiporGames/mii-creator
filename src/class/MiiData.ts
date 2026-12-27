import { StudioData } from "./struct/StudioData";
import { crc16, exportRCD, faceTextures, newMii, readWii } from "./struct/RFLStoreData";
import {
  Ver3EyeColorTable, Ver3GlassColorTable, Ver3HairColorTable, Ver3MouthColorTable
} from "../constants/ColorTables";

// The original tabs and FFL use Studio indices. Keep Wii-only flags and IDs intact.
interface Mii extends StudioData {
  nickname: string;
  creator: string;
  favorite: number;
  localonly: number;
  miiId: number;
  systemId: number;
  birthMonth: number;
  birthDay: number;
  special: boolean;
}

class Mii {
  #original?: Uint8Array;
  eyeAspect = 3;
  eyebrowAspect = 3;
  mouthAspect = 3;

  constructor(bytes?: Uint8Array) {
    const w = bytes ? readWii(bytes) : newMii();
    this.#original = bytes?.slice(0, 74);
    Object.assign(this, w, {
      nickname: w.name, creator: w.creatorName,
      facelineColor: w.faceColor, facelineType: w.faceType,
      mustacheScale: w.beardScale, mustacheY: w.beardY,
      hairColor: Ver3HairColorTable[w.hairColor],
      beardColor: Ver3HairColorTable[w.beardColor],
      eyebrowColor: Ver3HairColorTable[w.eyebrowColor],
      eyeColor: Ver3EyeColorTable[w.eyeColor],
      glassColor: Ver3GlassColorTable[w.glassColor],
      mouthColor: Ver3MouthColorTable[w.mouthColor],
      special: !(w.miiId & 0x80000000)
    });
  }

  get faceTex() {
    return faceTextures.findIndex(([make, wrinkle]) =>
      make === this.facelineMake && wrinkle === this.facelineWrinkle);
  }
  set faceTex(index: number) {
    [this.facelineMake, this.facelineWrinkle] = faceTextures[index];
  }

  export(format: "rcd" | "rsd" | "studioData"): Uint8Array<ArrayBuffer> {
    if (format === "studioData") return new Uint8Array(StudioData.pack(this));
    const raw = exportRCD({
      ...this, name: this.nickname, creatorName: this.creator,
      faceColor: this.facelineColor, faceType: this.facelineType, faceTex: this.faceTex,
      beardScale: this.mustacheScale, beardY: this.mustacheY,
      hairColor: Ver3HairColorTable.indexOf(this.hairColor),
      beardColor: Ver3HairColorTable.indexOf(this.beardColor),
      eyebrowColor: Ver3HairColorTable.indexOf(this.eyebrowColor),
      eyeColor: Ver3EyeColorTable.indexOf(this.eyeColor),
      glassColor: Ver3GlassColorTable.indexOf(this.glassColor),
      mouthColor: Ver3MouthColorTable.indexOf(this.mouthColor)
    });
    if (this.#original) {
      // Reapply only changes to the decoded fields; padding in untouched fields
      // (including bytes after a name's terminator) belongs to the source file.
      const original = readWii(this.#original);
      const before = exportRCD(original);
      const packed = raw.slice();
      for (let i = 0; i < raw.length; i++) {
        raw[i] = this.#original[i] ^ before[i] ^ raw[i];
      }
      if (original.name !== this.nickname) raw.set(packed.subarray(2, 22), 2);
      if (original.creatorName !== this.creator) raw.set(packed.subarray(54, 74), 54);
    }
    if (format === "rcd") return raw;
    const rsd = new Uint8Array(76);
    rsd.set(raw);
    new DataView(rsd.buffer).setUint16(74, crc16(raw));
    return rsd;
  }
}

export default Mii;
