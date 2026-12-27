import Mii from "../class/MiiData";
import type { MiiEditor } from "../class/MiiEditor";
import { RflDatabase } from "../class/RflDatabase";

export interface OpenedFile {
  name: string;
  bytes: Uint8Array<ArrayBuffer>;
  write?: (next: Uint8Array<ArrayBuffer>) => Promise<void>;
}

export interface FilePort {
  startup(): Promise<OpenedFile | undefined>;
  open(): Promise<OpenedFile | undefined>;
  drop(transfer: DataTransfer): Promise<OpenedFile | undefined>;
}

export function download(bytes: Uint8Array<ArrayBuffer>, name: string) {
  const link = document.createElement("a");
  link.download = name;
  link.href = URL.createObjectURL(new Blob([bytes], { type: "application/octet-stream" }));
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10000);
}

export class MiiLibrary {
  private source?: OpenedFile;
  private db?: RflDatabase;
  private slot = -1;
  private unsavedCopy = false;
  private timer?: ReturnType<typeof setTimeout>;
  private pending = Promise.resolve();
  private busy = false;
  private readonly panel = document.querySelector<HTMLElement>("#library")!;
  private readonly select = document.querySelector<HTMLSelectElement>("#db-slot")!;
  private readonly status = document.querySelector<HTMLElement>("#db-status")!;

  constructor(private editor: MiiEditor, private text: (es: string, en: string) => string) {
    editor.onEdit = () => {
      if (!this.db || this.slot < 0) return;
      clearTimeout(this.timer);
      this.timer = setTimeout(() => void this.flush(), 350);
    };
    this.select.onchange = () => void this.run(async () => {
      const slot = Number(this.select.value);
      await this.flush(true);
      if (this.slot < 0 && this.editor.dirty &&
          !confirm(this.text("¿Descartar el Mii sin añadir?", "Discard the Mii without adding it?"))) {
        this.select.value = "-1";
        return;
      }
      await this.selectSlot(slot);
    });
    document.querySelector<HTMLButtonElement>("#db-delete")!.onclick = () => void this.run(async () => {
      if (!this.db || this.slot < 0 ||
          !confirm(this.text("¿Eliminar el Mii seleccionado?", "Delete the selected Mii?"))) return;
      await this.flush(true);
      await this.commit(this.db.update(this.slot));
      await this.selectSlot(this.db.list().find(entry => entry.valid)?.slot ?? -1);
    });
    document.querySelector<HTMLButtonElement>("#db-export")!.onclick = () => void this.run(async () => {
      await this.flush();
      // Even if writing to the original fails, allow downloading the current draft.
      const next = this.draft();
      if (!next) return;
      download(next.bytes, "RFL_DB.dat");
      this.unsavedCopy = false;
    });
    document.querySelector<HTMLButtonElement>("#db-close")!.onclick = () => void this.run(async () => {
      if (!await this.canLeave()) return;
      this.source = this.db = undefined;
      await this.selectSlot(-1);
    });
  }

  get hasUnsavedChanges() { return this.editor.dirty || this.unsavedCopy; }

  private draft() {
    if (!this.db || this.slot < 0 || !this.editor.dirty) return this.db;
    if ([...this.editor.errors.values()].some(error => !error.valid)) throw new Error("invalid-mii");
    return this.db.update(this.slot, this.editor.mii.export("rcd"));
  }

  private async commit(next: RflDatabase) {
    if (this.db === next) return;
    if (this.source?.write) {
      this.status.textContent = this.text("Guardando…", "Saving…");
      await this.source.write(next.bytes);
      this.status.textContent = this.text("Guardado", "Saved");
    } else {
      this.unsavedCopy = true;
      this.status.textContent = this.text("Copia editada · descarga la base", "Copy edited · download the database");
    }
    this.db = next;
  }

  flush(raise = false): Promise<void> {
    clearTimeout(this.timer);
    const save = this.pending.then(async () => {
      if (!this.db || this.slot < 0 || !this.editor.dirty) return;
      const next = this.draft()!;
      const editorBytes = this.editor.mii.export("rcd");
      await this.commit(next);
      if (![...this.editor.errors.values()].some(error => !error.valid)) {
        const current = this.editor.mii.export("rcd");
        if (editorBytes.every((byte, i) => byte === current[i])) this.editor.dirty = false;
      }
      const label = this.db!.list().find(entry => entry.slot === this.slot)?.name;
      const option = Array.from(this.select.options).find(item => item.value === String(this.slot));
      if (label && option) option.text = label;
    });
    this.pending = save.catch(error => { this.status.textContent = this.errorText(error); });
    return raise ? save : this.pending;
  }

  private errorText(error: unknown) {
    switch ((error as Error).message) {
      case "full": return this.text("No quedan huecos en la base.", "The database has no free slots.");
      case "invalid-db": return this.text("Base Wii no válida o CRC incorrecto.", "Invalid Wii database or bad CRC.");
      case "invalid-mii": return this.text("Revisa los datos del Mii.", "Check the Mii data.");
      default: return this.text("No se pudo completar la operación: ", "Could not complete the operation: ") +
        (error as Error).message;
    }
  }

  private async run(action: () => Promise<void>) {
    if (this.busy) return;
    this.busy = true;
    this.editor.ui.base.elm.inert = true;
    try { await action(); }
    catch (error) {
      this.select.value = String(this.slot);
      if (this.db) this.status.textContent = this.errorText(error);
      else alert(this.errorText(error));
    } finally {
      this.editor.ui.base.elm.inert = false;
      this.busy = false;
    }
  }

  private async canLeave() {
    await this.flush();
    return !this.hasUnsavedChanges ||
      confirm(this.text("¿Descartar cambios sin guardar?", "Discard unsaved changes?"));
  }

  private async selectSlot(slot: number, draft?: Mii) {
    this.slot = slot;
    await this.editor.refresh(draft ?? new Mii(slot >= 0 ? this.db?.record(slot) : undefined));
    this.editor.dirty = false;
    this.render();
  }

  render() {
    this.panel.hidden = !this.db;
    document.body.classList.toggle("library-open", !!this.db);
    const name = document.querySelector<HTMLElement>("#db-name")!;
    name.title = name.textContent = this.source?.name ?? "";
    document.querySelector("#db-delete")!.textContent = this.text("Eliminar", "Delete");
    document.querySelector("#db-export")!.textContent = this.text("Descargar base", "Download database");
    document.querySelector("#db-close")!.textContent = this.text("Cerrar base", "Close database");
    this.select.replaceChildren(new Option(this.text("Nuevo Mii", "New Mii"), "-1"));
    for (const { slot, name, valid } of this.db?.list() ?? []) {
      const option = new Option(name || `${this.text("Slot no válido", "Invalid slot")} ${slot + 1}`, String(slot));
      option.disabled = !valid;
      this.select.add(option);
    }
    this.select.value = String(this.slot);
    document.querySelector<HTMLButtonElement>("#db-delete")!.disabled = this.slot < 0;
    const add = document.querySelector<HTMLButtonElement>("#db-add")!;
    add.textContent = this.text("Añadir Mii", "Add Mii");
    add.hidden = this.slot >= 0;
  }

  newMii() {
    return this.run(async () => {
      if (this.slot >= 0) await this.flush(true);
      else if (this.editor.dirty && !await this.canLeave()) return;
      await this.selectSlot(-1);
    });
  }

  install(raw: Uint8Array<ArrayBuffer>) {
    return this.run(() => this.insert(raw));
  }

  private async insert(raw: Uint8Array<ArrayBuffer>) {
    await this.flush(true);
    if (!this.db) return;
    const { slot, conflict } = this.db.findImportSlot(raw);
    if (conflict && !confirm(this.text("Ya existe ese ID. ¿Reemplazar el Mii?", "This ID already exists. Replace the Mii?"))) return;
    await this.commit(this.db.update(slot, raw));
    await this.selectSlot(slot);
  }

  get active() { return !!this.db; }

  open(file: OpenedFile) {
    return this.run(async () => {
      const { name, bytes } = file;
      if (/\.dat$/i.test(name) || new TextDecoder().decode(bytes.subarray(0, 4)) === "RNOD") {
        const db = new RflDatabase(bytes);
        if (!await this.canLeave()) return;
        this.source = file;
        this.db = db;
        this.unsavedCopy = false;
        this.status.textContent = file.write
          ? this.text("Guardado automático", "Autosave enabled")
          : this.text("Copia local · descarga los cambios", "Local copy · download changes");
        await this.selectSlot(db.list().find(entry => entry.valid)?.slot ?? -1);
        return;
      }
      if (/\.rsd$/i.test(name) && bytes.length !== 76) throw new Error("invalid-mii");
      const mii = new Mii(bytes);
      const raw = mii.export("rcd");
      // Match the portable importer for standalone files only.
      raw[0] &= 0x7f;
      if (this.db) {
        if (this.slot < 0 && this.editor.dirty && !await this.canLeave()) return;
        await this.insert(raw);
      } else if (await this.canLeave()) await this.selectSlot(-1, new Mii(raw));
    });
  }
}
