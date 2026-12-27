import "./util/PrepareThree";
import { MiiEditor } from "./class/MiiEditor";
import { getSoundManager, loadBaseSounds, playSound } from "./class/audio/SoundManager";
import { prepareFFLAsync } from "./util/FFLLoader";
import { getSetting, shaders } from "./util/SettingsHelper";
import { download, miiFilename, MiiLibrary, type FilePort, type OpenedFile } from "./ui/MiiLibrary";

declare global {
  interface Window {
    editor: MiiEditor | null;
    miiFiles?: FilePort;
    eyeScleraHack?: boolean;
  }
}
const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const language = $<HTMLSelectElement>("lang");
const shader = $<HTMLSelectElement>("shader");
const music = $<HTMLInputElement>("music");
const effects = $<HTMLInputElement>("effects");
const file = $<HTMLInputElement>("file");
const dialog = $<HTMLDialogElement>("settings-dialog");
const audio = document.querySelector("audio")!;
const sounds = getSoundManager();
let editor: MiiEditor;
let library: MiiLibrary;
let effectsReady: Promise<void>;
language.value = localStorage.getItem("editmii.lang") === "en" ? "en" : "es";
const text = (es: string, en: string) => language.value === "en" ? en : es;

function translate() {
  document.documentElement.lang = language.value;
  const en: Record<string, string> = {
    "Nuevo": "New", "Abrir": "Open", "Exportar .RSD": "Export .RSD", "Ajustes": "Settings",
    "Idioma": "Language", "Música": "Music", "Efectos de sonido": "Sound effects", "Listo": "Done",
    "Probar sonido": "Test sound"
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
  if (effects.checked && sounds.audioContext.state !== "running")
    void sounds.audioContext.resume().catch(console.warn);
  if (music.checked && audio.paused && !audio.error) void audio.play().catch(console.warn);
}
for (const type of ["pointerdown", "click", "keydown"])
  document.addEventListener(type, event => { if (event.isTrusted) startAudio(); }, { capture: true });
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
$("test-audio").onclick = async () => {
  const status = $("audio-status");
  status.hidden = false;
  startAudio();
  if (!music.checked && !effects.checked) {
    status.textContent = text("Activa la música o los efectos para probarlos.", "Enable music or effects to test them.");
    return;
  }
  try {
    if (effects.checked) {
      await sounds.audioContext.resume();
      await effectsReady;
      if (!sounds.soundBufs.select) throw new Error("select");
      playSound("select");
    }
    if (music.checked) await audio.play();
    status.textContent = text("Prueba en reproducción. Si no se oye, revisa la salida y el mezclador de Windows.",
      "Test playing. If you hear nothing, check your output and the Windows volume mixer.");
  } catch {
    status.textContent = text("No se pudo reproducir el audio. Comprueba los archivos y la salida de sonido.",
      "Audio could not play. Check the audio files and output device.");
  }
};

async function openFile(source: File): Promise<OpenedFile> {
  if (source.size > 2_000_000) throw new Error(text("Archivo demasiado grande.", "File is too large."));
  return { name: source.name, bytes: new Uint8Array(await source.arrayBuffer()) };
}
async function openFrom(getFile: () => Promise<OpenedFile | undefined>) {
  if (!library) return;
  try {
    const source = await getFile();
    if (source) await library.open(source);
  } catch (error) {
    alert((error as Error).message);
  }
}
$("new").onclick = () => library.newMii();
$("open").onclick = () => window.miiFiles ? openFrom(() => window.miiFiles!.open()) : file.click();
file.onchange = async () => {
  const source = file.files?.[0];
  file.value = "";
  if (source) await openFrom(() => openFile(source));
};
document.addEventListener("dragover", event => {
  if (event.dataTransfer?.types.includes("Files")) event.preventDefault();
});
document.addEventListener("drop", event => {
  const transfer = event.dataTransfer;
  if (!transfer?.files.length) return;
  event.preventDefault();
  if (transfer.files.length !== 1) {
    alert(text("Arrastra un archivo cada vez.", "Drop one file at a time."));
    return;
  }
  const source = transfer.files[0];
  void openFrom(() => window.miiFiles ? window.miiFiles.drop(transfer) : openFile(source));
});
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
  download(bytes, miiFilename(mii));
  if (!library.active) editor.dirty = false;
  editor.ui.scene.playEndingAnimation();
};
$("db-add").onclick = () => {
  if ([...editor.errors.values()].some(error => !error.valid)) return;
  try { void library.install(editor.mii.export("rcd")); }
  catch (error) { alert((error as Error).message); }
};
window.addEventListener("beforeunload", e => {
  if (library?.hasUnsavedChanges) { e.preventDefault(); e.returnValue = true; }
});

$("settings").onclick = () => dialog.showModal();
language.onchange = () => {
  localStorage.setItem("editmii.lang", language.value);
  translate();
  library.render();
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
  effectsReady = loadBaseSounds().catch(console.warn);
  await prepareFFLAsync();
  editor = new MiiEditor();
  await editor.initialized;
  library = new MiiLibrary(editor, text);
  $("loading").hidden = true;
  document.querySelector("header")!.inert = false;
  if (window.miiFiles) await openFrom(() => window.miiFiles!.startup());
}
start().catch(error => {
  console.error(error);
  editor?.hideLoadIndicator();
  $("loading").textContent = text("No se pudo cargar el editor. Comprueba WebGL 2 y los archivos locales.",
    "Could not load the editor. Check WebGL 2 and the local files.");
});
