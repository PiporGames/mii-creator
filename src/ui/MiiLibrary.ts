import Mii from "../class/MiiData";
import type { MiiEditor } from "../class/MiiEditor";
import { RflDatabase } from "../class/RflDatabase";
import EditorIcons from "../constants/EditorIcons";
import { MiiFavoriteColorLookupTable } from "../constants/ColorTables";
import { playSound } from "../class/audio/SoundManager";
import { getSetting } from "../util/SettingsHelper";
import { MiiPortraits } from "./MiiPortraits";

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

export function miiFilename(mii: Mii) {
  return mii.nickname.trim().replace(/[\\/:*?"<>|]/g, "_") + ".RSD";
}

const button = (id: string) => document.querySelector<HTMLButtonElement>(`#db-${id}`)!;

export class MiiLibrary {
  private source?: OpenedFile;
  private db?: RflDatabase;
  private slot = -1;
  private selected = -1;
  private unsavedCopy = false;
  private timer?: ReturnType<typeof setTimeout>;
  private pending = Promise.resolve();
  private busy = false;
  private readonly panel = document.querySelector<HTMLElement>("#library")!;
  private readonly menu = document.querySelector<HTMLDialogElement>("#mii-library")!;
  private readonly actions = document.querySelector<HTMLDialogElement>("#mii-actions")!;
  private readonly actionStatus = document.querySelector<HTMLElement>("#db-action-status")!;
  private readonly cards = document.querySelector<HTMLElement>("#db-cards")!;
  private readonly status = document.querySelector<HTMLElement>("#db-status")!;
  private readonly portraits = new MiiPortraits();
  private readonly images = new Map<number, { key: string; url: string }>();
  private pendingPortrait = Promise.resolve();
  private portraitObserver?: IntersectionObserver;

  constructor(private editor: MiiEditor, private text: (es: string, en: string) => string) {
    editor.onEdit = () => {
      if (!this.db || this.slot < 0) return;
      clearTimeout(this.timer);
      this.timer = setTimeout(() => void this.flush(), 350);
    };
    button("show").onclick = () => this.show();
    button("edit").onclick = () => void this.edit(this.selected);
    button("new").onclick = () => void this.newMii();
    button("import").onclick = () => document.querySelector<HTMLButtonElement>("#open")!.click();
    button("settings").onclick = () => document.querySelector<HTMLButtonElement>("#settings")!.click();
    button("rsd").onclick = () => void this.run(async () => {
      await this.flush(true);
      if (!this.db || this.selected < 0) return;
      const mii = new Mii(this.db.record(this.selected));
      download(mii.export("rsd"), miiFilename(mii));
    });
    for (const dialog of [this.menu, this.actions]) {
      dialog.addEventListener("cancel", event => { if (this.busy) event.preventDefault(); });
    }
    button("delete").onclick = () => void this.run(async () => {
      const slot = this.selected;
      if (!this.db || slot < 0) return;
      const { nickname } = new Mii(this.db.record(slot));
      if (!confirm(this.text(`¿Eliminar a ${nickname}?`, `Delete ${nickname}?`))) return;
      await this.flush(true);
      await this.commit(this.db.update(slot));
      this.actions.close();
      this.selected = this.db.list().find(entry => entry.valid)?.slot ?? -1;
      if (this.slot === slot) await this.selectSlot(-1);
      else this.render();
      (this.cards.querySelector<HTMLButtonElement>('[data-selected="true"]') ?? button("new")).focus();
    });
    button("export").onclick = () => void this.run(async () => {
      await this.flush();
      // Even if writing to the original fails, allow downloading the current draft.
      const next = this.draft();
      if (!next) return;
      download(next.bytes, "RFL_DB.dat");
      this.unsavedCopy = false;
      this.setStatus(this.text("Copia descargada", "Copy downloaded"));
    });
  }

  get hasUnsavedChanges() { return this.editor.dirty || this.unsavedCopy; }

  private setStatus(message: string) {
    this.status.textContent = message;
    document.querySelector("#db-dialog-status")!.textContent = message;
    button("export").hidden = !this.unsavedCopy;
  }

  private show() {
    if (!this.db) return;
    if (this.slot >= 0) this.selected = this.slot;
    this.render();
    if (!this.menu.open) this.menu.showModal();
    this.cards.querySelector<HTMLButtonElement>('[data-selected="true"]')?.focus();
    playSound("select_tab");
  }

  private edit(slot: number) {
    return this.run(async () => {
      if (slot < 0) return;
      await this.flush(true);
      if (this.slot < 0 && this.editor.dirty &&
          !confirm(this.text("¿Descartar el Mii sin añadir?", "Discard the Mii without adding it?"))) return;
      await this.selectSlot(slot);
      this.actions.close();
      this.menu.close();
    });
  }

  private draft() {
    if (!this.db || this.slot < 0 || !this.editor.dirty) return this.db;
    if ([...this.editor.errors.values()].some(error => !error.valid)) throw new Error("invalid-mii");
    return this.db.update(this.slot, this.editor.mii.export("rcd"));
  }

  private async commit(next: RflDatabase) {
    if (this.db === next) return;
    if (this.source?.write) {
      this.setStatus(this.text("Guardando…", "Saving…"));
      await this.source.write(next.bytes);
      this.setStatus(this.text("Guardado", "Saved"));
    } else {
      this.unsavedCopy = true;
      this.setStatus(this.text("Copia editada · descarga la base", "Copy edited · download the database"));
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
      if (this.menu.open) this.render();
    });
    this.pending = save.catch(error => { this.setStatus(this.errorText(error)); });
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
    this.actionStatus.hidden = true;
    this.editor.ui.base.elm.inert = true;
    try { await action(); }
    catch (error) {
      if (this.db) {
        this.setStatus(this.errorText(error));
        if (this.actions.open) {
          this.actionStatus.textContent = this.errorText(error);
          this.actionStatus.hidden = false;
        }
      }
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
    const entries = this.db?.list() ?? [];
    document.querySelector("#db-heading")!.textContent = this.text("Biblioteca de Miis", "Mii library");
    document.querySelector("#db-count")!.textContent = `${entries.length} / 100 Miis`;
    const labels = {
      show: this.text(`Biblioteca · ${entries.length}/100`, `Library · ${entries.length}/100`),
      dismiss: this.text("Cancelar", "Cancel"),
      edit: this.text("Editar", "Edit"), delete: this.text("Eliminar", "Delete"),
      rsd: this.text("Exportar .RSD", "Export .RSD"),
      new: this.text("Nuevo Mii", "New Mii"), import: this.text("Importar", "Import"),
      settings: this.text("Ajustes", "Settings"),
      export: this.text("Descargar base editada", "Download edited database"),
      add: this.text("Añadir Mii", "Add Mii")
    };
    for (const [id, label] of Object.entries(labels)) button(id).textContent = label;
    button("add").hidden = this.slot >= 0;
    this.cards.replaceChildren();
    this.portraitObserver?.disconnect();
    const previews = new Map<Element, Mii>();
    this.portraitObserver = new IntersectionObserver(items => {
      for (const { target, isIntersecting } of items) {
        if (!isIntersecting) continue;
        this.portraitObserver?.unobserve(target);
        const mii = previews.get(target);
        if (!mii) continue;
        previews.delete(target);
        const slot = Number(target.parentElement?.dataset.slot);
        this.pendingPortrait = this.pendingPortrait.then(async () => {
          if (!target.isConnected || !this.menu.open) return;
          const key = `${await getSetting("shaderType")}:${mii.export("studioData")}`;
          const cached = this.images.get(slot);
          const url = cached?.key === key ? cached.url : await this.portraits.draw(mii);
          this.images.set(slot, { key, url });
          const image = new Image();
          image.alt = "";
          image.src = url;
          target.replaceChildren(image);
        }).catch(console.warn);
      }
    });
    for (const { slot, name, valid } of entries) {
      const card = document.createElement("button");
      card.type = "button";
      card.className = "library-card";
      card.dataset.slot = String(slot);
      card.setAttribute("aria-haspopup", "dialog");
      card.disabled = !valid;
      const label = document.createElement("span");
      label.className = "library-card-name";
      label.textContent = name || `${this.text("Slot no válido", "Invalid slot")} ${slot + 1}`;
      const icon = document.createElement("span");
      icon.className = "library-card-icon";
      icon.setAttribute("aria-hidden", "true");
      const mii = valid ? new Mii(this.db!.record(slot)) : undefined;
      if (mii) {
        icon.innerHTML = this.editor.icons.face[mii.facelineType] || EditorIcons.head;
        card.style.setProperty("--mii-color", `#${MiiFavoriteColorLookupTable[mii.favoriteColor].toString(16).padStart(6, "0")}`);
        previews.set(icon, mii);
        this.portraitObserver.observe(icon);
      } else icon.innerHTML = EditorIcons.head;
      card.append(icon, label);
      if (mii?.favorite) {
        const favorite = document.createElement("span");
        favorite.className = "library-favorite";
        favorite.innerHTML = EditorIcons.favorite;
        favorite.setAttribute("aria-label", this.text("Favorito", "Favorite"));
        card.append(favorite);
      }
      card.onclick = () => {
        this.selected = slot;
        this.updateSelection();
        this.actionStatus.hidden = true;
        this.actions.showModal();
        playSound("select_part");
      };
      this.cards.append(card);
    }
    const empty = document.querySelector<HTMLElement>("#db-empty")!;
    empty.hidden = entries.length !== 0;
    empty.textContent = this.text("No hay Miis. Importa un archivo o crea uno nuevo.", "No Miis yet. Import a file or create one.");
    this.updateSelection();
  }

  private updateSelection() {
    const current = this.cards.querySelector<HTMLButtonElement>(`[data-slot="${this.selected}"]:enabled`);
    for (const card of Array.from(this.cards.children)) card.setAttribute("data-selected", String(card === current));
    for (const action of ["edit", "rsd", "delete"]) button(action).disabled = !current;
    document.querySelector("#db-selection")!.textContent = current?.querySelector(".library-card-name")?.textContent ||
      this.text("Elige un Mii", "Choose a Mii");
  }

  newMii() {
    return this.run(async () => {
      if (this.slot >= 0) await this.flush(true);
      else if (this.editor.dirty && !await this.canLeave()) return;
      await this.selectSlot(-1);
      this.menu.close();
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
    this.actions.close();
    this.selected = slot;
    await this.selectSlot(slot);
  }

  get active() { return !!this.db; }

  private async chooseDroppedDatabase() {
    const dialog = document.querySelector<HTMLDialogElement>("#db-drop-dialog")!;
    document.querySelector("#db-drop-heading")!.textContent = this.text("Base de datos de Miis", "Mii database");
    document.querySelector("#db-drop-description")!.textContent = this.db
      ? this.text("Abre la nueva base o añade sus Miis a la base activa. No se sobrescribirán los Miis existentes.",
        "Open the new database or add its Miis to the active database. Existing Miis won’t be overwritten.")
      : this.text("No hay una base activa donde importar los Miis.", "There is no active database to import the Miis into.");
    button("drop-load").textContent = this.text("Cargar nueva base", "Open new database");
    button("drop-import").textContent = this.text("Importar Miis a la base activa", "Import Miis into active database");
    button("drop-import").disabled = !this.db;
    button("drop-cancel").textContent = this.text("Cancelar", "Cancel");
    dialog.returnValue = "";
    const closed = new Promise<void>(resolve => dialog.addEventListener("close", () => resolve(), { once: true }));
    dialog.showModal();
    await closed;
    return dialog.returnValue;
  }

  open(file: OpenedFile, dropped = false) {
    return this.run(async () => {
      const { name, bytes } = file;
      if (/\.dat$/i.test(name) || new TextDecoder().decode(bytes.subarray(0, 4)) === "RNOD") {
        const db = new RflDatabase(bytes);
        if (dropped) {
          const choice = await this.chooseDroppedDatabase();
          if (choice === "import" && this.db) {
            await this.flush(true);
            const { database, imported, skipped } = this.db.mergeFrom(db);
            await this.commit(database);
            this.actions.close();
            this.show();
            this.setStatus(this.text(`Importados: ${imported}. Omitidos: ${skipped}.`,
              `Imported: ${imported}. Skipped: ${skipped}.`));
            return;
          }
          if (choice !== "load") return;
        }
        if (!await this.canLeave()) return;
        this.actions.close();
        this.source = file;
        this.db = db;
        this.unsavedCopy = false;
        this.setStatus(file.write
          ? this.text("Guardado automático", "Autosave enabled")
          : this.text("Copia local", "Local copy"));
        this.selected = db.list().find(entry => entry.valid)?.slot ?? -1;
        await this.selectSlot(-1);
        this.show();
        return;
      }
      if (/\.rsd$/i.test(name) && bytes.length !== 76) throw new Error("invalid-mii");
      const mii = new Mii(bytes);
      const raw = mii.export("rcd");
      if (this.db) {
        if (this.slot < 0 && this.editor.dirty && !await this.canLeave()) return;
        await this.insert(raw);
      } else if (await this.canLeave()) await this.selectSlot(-1, new Mii(raw));
    });
  }
}
