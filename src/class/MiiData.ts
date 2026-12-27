import { StudioData } from "./struct/StudioData";
import { exportRSD, faceTextures, newMii, readWii } from "./struct/RFLStoreData";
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
  eyeAspect = 3;
  eyebrowAspect = 3;
  mouthAspect = 3;

  constructor(bytes?: Uint8Array) {
    const w = bytes ? readWii(bytes) : newMii();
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

  export(format: "rsd" | "studioData"): Uint8Array {
    if (format === "studioData") return StudioData.pack(this);
    return exportRSD({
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
  }
}

export default Mii;
