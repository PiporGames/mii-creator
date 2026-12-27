import { initializeFFL } from "../external/ffl.js/ffl.js";

let FFLModule: any;
export const getFFL = () => FFLModule;

export async function prepareFFLAsync() {
  const factory = (await import("../external/ffl.js/ffl-emscripten.js")).default;
  const runtime = await factory({
    locateFile: (path: string) => new URL("./" + path, import.meta.url).href
  });
  const response = await fetch("./FFLResHigh.dat");
  if (!response.ok) throw new Error(`FFLResHigh.dat: ${response.status}`);
  const data = new Uint8Array(await response.arrayBuffer());
  FFLModule = (await initializeFFL(data, runtime)).module;
}
