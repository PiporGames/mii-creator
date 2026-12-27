import {
  FeatureSetType,
  MiiPagedFeatureSet
} from "../components/MiiPagedFeatureSet";
import {
  SwitchMiiColorTable,
  Ver3GlassColorTable
} from "../../constants/ColorTables";
import { ArrayNum } from "../../util/Numbers";
import type { TabRenderInit } from "../../constants/TabRenderType";
import EditorIcons from "../../constants/EditorIcons";
import { RenderPart } from "../../class/MiiEditor";

import { _ } from "../../util/Lang";
const __ = _();

export function GlassesTab(data: TabRenderInit) {
  data.container.append(
    MiiPagedFeatureSet({
      mii: data.mii,
      onChange: data.callback,
      entries: {
        glassType: {
          label: __("Type"),
          items: ArrayNum(9).map((k) => ({
            type: FeatureSetType.Icon,
            value: k,
            icon: data.icons.glasses[k],
            part: RenderPart.Head
          }))
        },
        glassColor: {
          label: data.useAccessibility ? __("Color") : EditorIcons.color,
          items: ArrayNum(6).map((k) => ({
              type: FeatureSetType.Icon,
              value: Ver3GlassColorTable[k],
              color: SwitchMiiColorTable[Ver3GlassColorTable[k]],
              part: RenderPart.Head
          }))
        },
        glassesPosition: {
          label: __("Position"),
          items: [
            {
              type: FeatureSetType.Range,
              property: "glassY",
              iconStart: EditorIcons.positionMoveUp,
              iconEnd: EditorIcons.positionMoveDown,
              soundStart: "position_down",
              soundEnd: "position_up",
              min: 0,
              max: 20,
              part: RenderPart.Head,
              inverse: true,
              label: data.useAccessibility ? __("Position") : undefined
            },
            {
              type: FeatureSetType.Range,
              property: "glassScale",
              iconStart: EditorIcons.positionSizeDown,
              iconEnd: EditorIcons.positionSizeUp,
              soundStart: "scale_down",
              soundEnd: "scale_up",
              min: 0,
              max: 7,
              part: RenderPart.Head,
              label: data.useAccessibility ? __("Scale") : undefined
            }
          ]
        }
      }
    })
  );
}
