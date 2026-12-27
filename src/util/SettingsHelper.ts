import { BodyType, ShaderType } from "../constants/BodyShaderTypes";

export const shaders = [
  ["No Lighting", ShaderType.LightDisabled],
  ["Simple", ShaderType.ThreePhong],
  ["Toon", ShaderType.ThreeToon],
  ["Wii U", ShaderType.WiiU],
  ["Wii U (Blinn)", ShaderType.WiiUBlinn],
  ["Wii U (Bright)", ShaderType.WiiUFFLIconWithBody],
  ["Wii U (Toon)", ShaderType.WiiUToon],
  ["Miitomo", ShaderType.Miitomo],
  ["Miitomo (Basic)", ShaderType.MiitomoBasic]
] as const;

export function getSetting(key: "shaderType"): Promise<ShaderType>;
export function getSetting(key: "bodyModel"): Promise<BodyType>;
export async function getSetting(key: "shaderType" | "bodyModel"): Promise<ShaderType | BodyType> {
  if (key === "bodyModel") return BodyType.WiiU;
  const saved = localStorage.getItem("editmii.shaderType");
  return shaders.find(([, value]) => value === saved)?.[1] ?? ShaderType.WiiU;
}
