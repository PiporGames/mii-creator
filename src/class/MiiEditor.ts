import Mii from "../class/MiiData";
import Html from "@datkat21/html";
import { TabList } from "../ui/components/TabList";
import EditorIcons from "../constants/EditorIcons";
import { CameraPosition, Mii3DScene } from "./3DScene";
import { EyeTab } from "../ui/tabs/Eye";
import { HeadTab } from "../ui/tabs/Head";
import type { TabBase } from "../constants/TabRenderType";
import { MiscTab } from "../ui/tabs/Misc";
import { NoseTab } from "../ui/tabs/Nose";
import { FavoriteColorTab } from "../ui/tabs/FavoriteColor";
import { MouthTab } from "../ui/tabs/Mouth";
import { HairTab } from "../ui/tabs/Hair";
import {
  MiiFavoriteColorIconTable,
  MiiFavoriteColorLookupTable,
  SwitchMiiColorTable,
  SwitchMiiColorTableLip
} from "../constants/ColorTables";
import { ScaleTab } from "../ui/tabs/Scale";
import { playSound } from "./audio/SoundManager";
import { FacialHairTab } from "../ui/tabs/FacialHair";
import { MoleTab } from "../ui/tabs/Mole";
import { EyebrowTab } from "../ui/tabs/Eyebrow";
import { GlassesTab } from "../ui/tabs/Glasses";
import { getSetting } from "../util/SettingsHelper";
export type IconSet = {
  face: string[];
  makeup: string[];
  wrinkles: string[];
  eyebrows: string[];
  eyes: string[];
  nose: string[];
  mouth: string[];
  mustache: string[];
  goatee: string[];
  hair: string[];
  glasses: string[];
};

export enum RenderPart {
  Head,
  Face,
  Body
}

export enum BodyUpdateType {
  None,
  ClothingUpdate,
  RepositionCamera
}

let activeMii: Mii;
export const getMii = () => activeMii;
let currentEditor: MiiEditor | null = null;

import { _ } from "../util/Lang";
const __ = _();

export class MiiEditor {
  mii: Mii;
  icons!: IconSet;

  ui!: {
    base: Html;
    mii: Html;
    scene: Mii3DScene;
    tabList: Html;
    tabContent: Html;
  };

  dirty: boolean;
  onEdit?: () => void;
  ready: boolean;
  initialized: Promise<void>;

  errors: Map<string, { valid: boolean; reason: string }>;
  useAccessibility!: boolean;

  static getCurrentEditor() {
    return currentEditor;
  }

  constructor() {
    window.editor = this;
    currentEditor = this;

    document.dispatchEvent(new CustomEvent("editor-launch"));

    this.showLoadIndicator();
    this.dirty = false;
    this.ready = false;
    this.errors = new Map();

    this.mii = new Mii();
    activeMii = this.mii;
    this.initialized = this.#setupUi();
  }

  #loadInterval!: Timer;

  // Stuff relating to load indicator
  showLoadIndicator() {
    const check = () => {
      if (this.ready) {
        this.hideLoadIndicator();
        return;
      } else {
        // javascript moment
        if (this.ui)
          if (this.ui.mii)
            if (this.ui.mii.qs(".loader"))
              this.ui.mii.qs(".loader")!.classOn("active");
      }
      playSound("wait");
    };
    check();
    this.#loadInterval = setInterval(check, 1000);
  }
  hideLoadIndicator() {
    clearInterval(this.#loadInterval);
    this.ui?.mii?.qs(".loader")?.classOff("active");
  }

  async #setupUi() {
    this.useAccessibility = false;

    this.icons = await fetch("./dist/icons.json").then((j) =>
      j.json()
    );
    this.ui = {} as unknown as any;
    this.#setupBase();
    this.ui.base.on("click", () => this.ui.scene?.stopEndingAnimation());
    this.#updateCssVars();
    await this.#setupMii();
    this.#setupTabs();
    await this.render();
    this.ready = true;
  }
  #setupBase() {
    this.ui.base = new Html("div").class("ui-base").appendTo("body");
  }
  async #setupMii() {
    this.ui.mii = new Html("div").class("mii-holder").appendTo(this.ui.base);
    this.ui.mii.append(
      new Html("button").class("mii-name").html("<span></span>" + EditorIcons.details)
        .on("click", () => this.ui.tabList.elm.querySelector<HTMLElement>(".tab:last-child")?.click())
    );
    this.ui.mii.append(
      new Html("div").html(EditorIcons.loading).class("loader", "active")
    );
    await this.#setup3D();
  }
  async #setup3D() {
    this.ui.scene = new Mii3DScene(
      this.mii,
      this.ui.mii.elm,
      undefined,
      undefined,
      undefined,
      this
    );
    this.ui.scene.cameraPan = true;
    this.ui.scene.focusCameraUpdate();
    await this.ui.scene.init();
    this.ui.mii.append(this.ui.scene.getRendererElement());
    // Resize after canvas is in the DOM so dimensions are correct
    this.ui.scene.resize();
    window.addEventListener("resize", this.resize);
    this.ui.scene.focusCamera(CameraPosition.MiiHead);
    this.ui.scene.getRendererElement().classList.add("ready");
    this.ui.mii.qs(".loader")!.classOff("active");
  }
  async #updateCssVars() {
    let glassesColor = SwitchMiiColorTable[this.mii.glassColor];

    let eyeColor = SwitchMiiColorTable[this.mii.eyeColor];
    let mouthColor = {
      top: SwitchMiiColorTableLip[this.mii.mouthColor],
      bottom: SwitchMiiColorTable[this.mii.mouthColor]
    };

    if (this.useAccessibility) {
      this.ui.base.style({
        "--eye-color": "#787880",
        "--icon-lip-color-top": "#780c0c",
        "--icon-lip-color-bottom": "#f00c08",
        "--icon-hair-tie":
          "#" +
          MiiFavoriteColorLookupTable[this.mii.favoriteColor]
            .toString(16)
            .padStart(6, "0"),
        "--icon-eyebrow-fill": "var(--text)",
        "--icon-hair-fill": "var(--text)",
        "--icon-facial-hair-fill": "#9b9b9b",
        "--icon-hat-fill": MiiFavoriteColorIconTable[0].top,
        "--icon-hat-stroke": MiiFavoriteColorIconTable[0].bottom,
        "--icon-custom-hat-fill": MiiFavoriteColorIconTable[0].top,
        "--icon-custom-hat-stroke": MiiFavoriteColorIconTable[0].bottom,
        "--icon-glasses-fill": "#787880",
        "--icon-glasses-shade": "#78788077"
      });
    } else {
      this.ui.base.style({
        "--eye-color": eyeColor,
        "--icon-lip-color-top": mouthColor.top,
        "--icon-lip-color-bottom": mouthColor.bottom,
        "--icon-hair-tie":
          "#" +
          MiiFavoriteColorLookupTable[this.mii.favoriteColor]
            .toString(16)
            .padStart(6, "0"),
        "--icon-eyebrow-fill": SwitchMiiColorTable[this.mii.eyebrowColor],
        "--icon-hair-fill": SwitchMiiColorTable[this.mii.hairColor],
        "--icon-facial-hair-fill": SwitchMiiColorTable[this.mii.beardColor],
        "--icon-hat-fill":
          MiiFavoriteColorIconTable[this.mii.favoriteColor].top,
        "--icon-hat-stroke":
          MiiFavoriteColorIconTable[this.mii.favoriteColor].bottom,
        "--icon-glasses-fill": glassesColor,
        "--icon-glasses-shade": glassesColor + "77"
      });
    }
  }
  #setupTabs() {
    this.ui.mii.qs(".mii-name span")!.text(this.mii.nickname);
    this.ui.mii.qs(".mii-name")!.attr({ title: __("Profile") });
    const TabInit = (Tab: TabBase, CameraFocusPart: CameraPosition) => {
      return async (content: Html) => {
        if (this.ui.scene) this.ui.scene.focusCamera(CameraFocusPart);
        await Tab({
          container: content,
          callback: (mii, forceRender, renderPart, bodyUpdateType) => {
            this.mii = mii;
            this.ui.mii.qs(".mii-name span")!.text(mii.nickname);
            activeMii = mii;
            // use of forceRender forces reload of the head in 3D mode
            this.render(forceRender, renderPart, bodyUpdateType);
            this.#updateCssVars();
            this.dirty = true;
            this.onEdit?.();
          },
          icons: this.icons,
          mii: this.mii,
          editor: this,
          useAccessibility: this.useAccessibility
        });
        if (this.ui.scene) this.ui.scene.resize();
      };
    };

    const tabs = TabList([
      {
        icon: EditorIcons.head,
        select: TabInit(HeadTab, CameraPosition.MiiHead)
      },
      {
        icon: EditorIcons.hair,
        select: TabInit(HairTab, CameraPosition.MiiHead)
      },
      {
        icon: EditorIcons.eyebrows,
        select: TabInit(EyebrowTab, CameraPosition.MiiHead)
      },
      {
        icon: EditorIcons.eyes,
        select: TabInit(EyeTab, CameraPosition.MiiHead)
      },
      {
        icon: EditorIcons.nose,
        select: TabInit(NoseTab, CameraPosition.MiiHead)
      },
      {
        icon: EditorIcons.mouth,
        select: TabInit(MouthTab, CameraPosition.MiiHead)
      },
      {
        icon: EditorIcons.facialHair,
        select: TabInit(FacialHairTab, CameraPosition.MiiHead)
      },
      {
        icon: EditorIcons.mole,
        select: TabInit(MoleTab, CameraPosition.MiiHead)
      },
      {
        icon: EditorIcons.glasses,
        select: TabInit(GlassesTab, CameraPosition.MiiHead)
      },
      {
        icon: EditorIcons.scale,
        select: TabInit(ScaleTab, CameraPosition.MiiFullBody)
      },
      {
        icon: EditorIcons.favoriteColor,
        select: TabInit(FavoriteColorTab, CameraPosition.MiiFullBody)
      },
      {
        icon: EditorIcons.details,
        select: TabInit(MiscTab, CameraPosition.MiiFullBody)
      },
    ]);
    this.ui.tabList = tabs.list;
    this.ui.tabContent = tabs.content;
    const labels = ["Face", "Hair", "Eyebrows", "Eyes", "Nose", "Mouth", "Facial hair",
      "Mole", "Glasses", "Body", "Favorite Color", "Profile"];
    tabs.list.qsa(".tab")?.forEach((el, i) => {
      el?.attr({ title: __(labels[i]), "aria-label": __(labels[i]) });
    });
    this.ui.base.appendMany(tabs.list, tabs.content);
  }

  async render(
    forceReloadHead: boolean = true,
    renderPart: RenderPart = RenderPart.Head,
    bodyUpdateType: BodyUpdateType = BodyUpdateType.None
  ) {
    this.ui.scene.mii = this.mii;
    if (renderPart === RenderPart.Body || bodyUpdateType !== BodyUpdateType.None)
      await this.ui.scene.updateBody(bodyUpdateType);
    if (renderPart !== RenderPart.Body && forceReloadHead) {
      await this.ui.scene.updateMiiHead(renderPart);
      this.ui.scene.sparkle();
    }
  }

  async refresh(mii = this.mii) {
    this.ui.scene.stopEndingAnimation();
    this.mii = activeMii = mii;
    this.errors.clear();
    this.ui.scene.shaderType = await getSetting("shaderType");
    await this.render(true, RenderPart.Head, BodyUpdateType.ClothingUpdate);
    this.#updateCssVars();
    this.ui.tabList.cleanup();
    this.ui.tabContent.cleanup();
    this.#setupTabs();
    this.ui.scene.resize();
  }

  private resize = () => this.ui.scene.resize();
}
