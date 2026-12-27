import Html from "@datkat21/html";
import type { TabRenderInit } from "../../constants/TabRenderType";
import { Input } from "../components/Input";
import { monthDays } from "../../class/struct/RFLStoreData";
import { BodyUpdateType, RenderPart } from "../../class/MiiEditor";
import { decodeUTF16LE, encodeUTF16LE } from "../../util/dataConvert";

import { _ } from "../../util/Lang";
import {
  FeatureSetType,
  MiiPagedFeatureSet
} from "../components/MiiPagedFeatureSet";
import EditorIcons from "../../constants/EditorIcons";
const __ = _();

export function MiscTab(data: TabRenderInit) {
  const tmpMii = data.mii;
  const setProp = <K extends keyof typeof tmpMii>(prop: K, val: typeof tmpMii[K]) => {
    tmpMii[prop] = val;
    data.callback(tmpMii, false, RenderPart.Head, BodyUpdateType.None);
    return true;
  };
  const month = document.createElement("select");
  const day = document.createElement("select");
  month.setAttribute("aria-label", __("Month"));
  day.setAttribute("aria-label", __("Day"));
  const fmt = new Intl.DateTimeFormat(document.documentElement.lang, { month: "long" });
  monthDays.forEach((_, i) => month.add(new Option(i ? fmt.format(new Date(2000, i - 1, 1)) : "—", String(i))));
  month.value = String(tmpMii.birthMonth);
  function showDays() {
    day.replaceChildren();
    day.disabled = !tmpMii.birthMonth;
    if (day.disabled) day.add(new Option("—", "0"));
    for (let i = 1; i <= monthDays[tmpMii.birthMonth]; i++) day.add(new Option(String(i)));
    day.value = String(tmpMii.birthDay);
  }
  showDays();
  month.onchange = () => {
    tmpMii.birthDay = Math.min(tmpMii.birthDay || 1, monthDays[Number(month.value)]);
    setProp("birthMonth", Number(month.value));
    showDays();
  };
  day.onchange = () => setProp("birthDay", Number(day.value));
  const mingle = document.createElement("input");
  mingle.type = "checkbox";
  mingle.checked = !tmpMii.localonly;
  mingle.onchange = () => setProp("localonly", Number(!mingle.checked));
  data.container.appendMany(
    new Html("div")
      .style({
        padding: "1rem",
        display: "flex",
        "flex-direction": "column",
        gap: "1rem"
      })
      .appendMany(
        Input(
          // mii's name
          __("Name"),
          data.mii.nickname,
          // set
          (name) => setProp("nickname", name.trim()),
          // validate
          (name) => {
            const nameBuffer = encodeUTF16LE(name);

            // Empty string check
            let nameStr = decodeUTF16LE(nameBuffer);
            if (nameStr.trim() === "") return __("Name is empty");

            // Name length check
            if (nameBuffer.length > 0x14) return __("Name is too long");
            if (nameBuffer.length === 0) return __("Name is too short");

            return true;
          },
          data.editor
        ),
        Input(
          // mii's creator name
          __("Creator"),
          data.mii.creator,
          // set
          (creator) => setProp("creator", creator.trim()),
          // validate
          (name) => {
            const nameBuffer = encodeUTF16LE(name);

            // Empty string check
            let nameStr = decodeUTF16LE(nameBuffer);
            if (nameStr.length === 0) return true;
            if (nameStr.trim() === "") return __("Creator name is empty");

            // Name length check
            if (nameBuffer.length > 0x14) return __("Creator name is too long");

            return true;
          },
          data.editor
        ),
        new Html("div").class("birthday").text(__("Birthday")).appendMany(month, day),
        new Html("label").class("birthday").text(__("Allow mingling")).append(mingle)
      ),
    new Html("div")
      .class("input-group")
      .style({
        height: "max-content"
        // margin: "0 -16px 0 -16px",
        // width: "calc(100% + 32px)"
      })
      .appendMany(
        MiiPagedFeatureSet({
          mii: data.mii,
          onChange: data.callback,
          entries: {
            gender: {
              label: __("Gender"),
              header: __("Gender"),
              items: [
                {
                  type: FeatureSetType.Switch,
                  iconOff: data.useAccessibility
                    ? __("Male")
                    : EditorIcons.genderMale,
                  iconOn: data.useAccessibility
                    ? __("Female")
                    : EditorIcons.genderFemale,
                  property: "gender",
                  isNumber: true,
                  forceRender: true,
                  part: RenderPart.Body,
                  bodyUpdateType: BodyUpdateType.ClothingUpdate,
                  soundOff: "select_misc",
                  soundOn: "select_misc"
                }
              ]
            },
            favorite: {
              label: __("Favorite"),
              header: __("Favorite"),
              items: [
                {
                  type: FeatureSetType.Switch,
                  iconOff: __("Normal"),
                  iconOn: __("Favorite"),
                  property: "favorite",
                  isNumber: true,
                  forceRender: false,
                  part: RenderPart.Body,
                  bodyUpdateType: BodyUpdateType.ClothingUpdate,
                  soundOff: "select_color",
                  soundOn: "select_color"
                }
              ]
            }
          }
        }, true)
      )
  );
}
