import "./util/PrepareThree";
import { MiiEditor } from "./class/MiiEditor";
import Mii from "./class/MiiData";
import { getSoundManager, loadBaseSounds, playSound } from "./class/audio/SoundManager";
import { prepareFFLAsync } from "./util/FFLLoader";
import { getSetting, shaders } from "./util/SettingsHelper";

declare global {
  interface Window {
    editor: MiiEditor | null;
    eyeScleraHack?: boolean;
  }
}
const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const language = $<HTMLSelectElement>("lang");
const shader = $<HTMLSelectElement>("shader");
const music = $<HTMLInputElement>("music");
const effects = $<HTMLInputElement>("effects");
const file = $<HTMLInputElement>("file");
const dialog = document.querySelector("dialog")!;
const audio = document.querySelector("audio")!;
const sounds = getSoundManager();
let editor: MiiEditor;
language.value = localStorage.getItem("editmii.lang") === "en" ? "en" : "es";
const text = (es: string, en: string) => language.value === "en" ? en : es;

function translate() {
  document.documentElement.lang = language.value;
  const en: Record<string, string> = {
    "Nuevo": "New", "Abrir": "Open", "Exportar .RSD": "Export .RSD", "Ajustes": "Settings",
    "Idioma": "Language", "Música": "Music", "Efectos de sonido": "Sound effects", "Listo": "Done"
  };
  document.querySelectorAll<HTMLElement>("[data-t]").forEach(el => {
    const key = el.dataset.t!;
    el.textContent = text(key, en[key]);
  });
  $("settings").title = text("Ajustes", "Settings");
  $("settings").setAttribute("aria-label", $("settings").title);
  $("loading").textContent = text("Cargando…", "Loading…");
  shader.options[0].text = text("Sin iluminación", "No Lighting");
}

music.checked = localStorage.getItem("editmii.music") !== "off";
effects.checked = localStorage.getItem("editmii.effects") !== "off";
audio.volume = 0.22;
sounds.setVolume(0.28);
if (!effects.checked) sounds.mute();
function startAudio() {
  if (effects.checked) sounds.audioContext.resume().catch(console.warn);
  if (music.checked && audio.paused) audio.play().catch(console.warn);
}
document.addEventListener("click", startAudio, { once: true });
document.addEventListener("keydown", startAudio, { once: true });
music.onchange = () => {
  localStorage.setItem("editmii.music", music.checked ? "on" : "off");
  if (music.checked) startAudio();
  else audio.pause();
};
effects.onchange = () => {
  localStorage.setItem("editmii.effects", effects.checked ? "on" : "off");
  if (effects.checked) {
    sounds.unmute();
    startAudio();
    playSound("select");
  } else sounds.mute();
};

function canReplace() {
  return !editor.dirty || confirm(text("¿Descartar los cambios sin exportar?", "Discard unexported changes?"));
}
async function replace(mii: Mii) {
  if (!canReplace()) return;
  await editor.refresh(mii);
  editor.dirty = false;
}
$("new").onclick = () => replace(new Mii());
$("open").onclick = () => file.click();
file.onchange = async () => {
  const source = file.files?.[0];
  file.value = "";
  if (!source) return;
  let mii: Mii;
  try {
    if (![74, 76].includes(source.size) || (/\.rsd$/i.test(source.name) && source.size !== 76))
      throw new RangeError("size");
    mii = new Mii(new Uint8Array(await source.arrayBuffer()));
  } catch {
    alert(text("Archivo de Wii no válido. Comprueba los datos y el CRC.", "Invalid Wii file. Check data and CRC."));
    return;
  }
  await replace(mii);
};
$("export").onclick = () => {
  const error = [...editor.errors.values()].find(entry => !entry.valid);
  if (error) return alert(error.reason);
  const mii = editor.mii;
  let bytes;
  try {
    bytes = mii.export("rsd");
  } catch (error) {
    alert(text("Revisa este campo antes de exportar: ", "Check this field before exporting: ") + (error as Error).message);
    return;
  }
  const link = document.createElement("a");
  link.download = mii.nickname.trim().replace(/[\\/:*?"<>|]/g, "_") + ".RSD";
  link.href = URL.createObjectURL(new Blob([bytes.slice()], { type: "application/octet-stream" }));
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10000);
  editor.dirty = false;
  editor.ui.scene.playEndingAnimation();
};
window.addEventListener("beforeunload", e => {
  if (editor?.dirty) { e.preventDefault(); e.returnValue = true; }
});

$("settings").onclick = () => dialog.showModal();
language.onchange = () => {
  localStorage.setItem("editmii.lang", language.value);
  translate();
  editor.refresh();
};
shader.onchange = () => {
  localStorage.setItem("editmii.shaderType", shader.value);
  editor.refresh();
};
async function start() {
  for (const [label, value] of shaders) shader.add(new Option(label, value));
  translate();
  shader.value = await getSetting("shaderType");
  loadBaseSounds().catch(console.warn);
  await prepareFFLAsync();
  editor = new MiiEditor();
  await editor.initialized;
  $("loading").hidden = true;
  document.querySelector("header")!.inert = false;
}
start().catch(error => {
  console.error(error);
  editor?.hideLoadIndicator();
  $("loading").textContent = text("No se pudo cargar el editor. Comprueba WebGL 2 y los archivos locales.",
    "Could not load the editor. Check WebGL 2 and the local files.");
});
