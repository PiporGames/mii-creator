import {
  FeatureSetType,
  MiiPagedFeatureSet,
  type FeatureSetIconItem
} from "../components/MiiPagedFeatureSet";
import {
  SwitchMiiColorTable,
  Ver3EyeColorTable
} from "../../constants/ColorTables";
import { ArrayNum } from "../../util/Numbers";
import type { TabRenderInit } from "../../constants/TabRenderType";
import EditorIcons from "../../constants/EditorIcons";
import { RenderPart } from "../../class/MiiEditor";
import {
  MiiEyeRotationGroups,
  MiiEyeTable,
  rearrangeArray
} from "../../constants/MiiFeatureTable";

import { _ } from "../../util/Lang";
const __ = _();

export function EyeTab(data: TabRenderInit) {
  data.container.append(
    MiiPagedFeatureSet({
      mii: data.mii,
      onChange: data.callback,
      entries: {
        eyeType: {
          label: __("Type"),
          items: rearrangeArray(
            ArrayNum(48).map(
              (k) =>
                ({
                  type: FeatureSetType.Icon,
                  value: k,
                  icon: data.icons.eyes[k],
                  part: RenderPart.Face,
                  preSelectCallback(tmpMii) {
                    // new - old
                    tmpMii.eyeRotate = Math.max(0, Math.min(7, tmpMii.eyeRotate +
                      MiiEyeRotationGroups[k] -
                      MiiEyeRotationGroups[tmpMii.eyeType]));
                  }
                }) as FeatureSetIconItem
            ),
            MiiEyeTable
          )
        },
        eyeColor: {
          label: data.useAccessibility ? __("Color") : EditorIcons.color,
          items: [
            ...ArrayNum(6).map(
              (k) =>
                ({
                  type: FeatureSetType.Icon,
                  value: Ver3EyeColorTable[k],
                  color: SwitchMiiColorTable[Ver3EyeColorTable[k]],
                  part: RenderPart.Face
                }) as FeatureSetIconItem
            )
          ]
        },
        eyePosition: {
          label: __("Position"),
          items: [
            {
              type: FeatureSetType.Range,
              property: "eyeY",
              iconStart: EditorIcons.positionMoveUp,
              iconEnd: EditorIcons.positionMoveDown,
              soundStart: "position_down",
              soundEnd: "position_up",
              min: 0,
              max: 18,
              part: RenderPart.Face,
              inverse: true,
              label: data.useAccessibility ? __("Position") : undefined
            },
            {
              type: FeatureSetType.Range,
              property: "eyeX",
              iconStart: EditorIcons.positionPushIn,
              iconEnd: EditorIcons.positionPushOut,
              soundStart: "move_together",
              soundEnd: "move_apart",
              min: 0,
              max: 12,
              part: RenderPart.Face,
              label: data.useAccessibility ? __("Spacing") : undefined
            },
            {
              type: FeatureSetType.Range,
              property: "eyeRotate",
              iconStart: EditorIcons.positionRotateCW,
              iconEnd: EditorIcons.positionRotateCCW,
              soundStart: "rotate_cw",
              soundEnd: "rotate_ccw",
              min: 0,
              max: 7,
              part: RenderPart.Face,
              label: data.useAccessibility ? __("Rotation") : undefined
            },
            {
              type: FeatureSetType.Range,
              property: "eyeScale",
              iconStart: EditorIcons.positionSizeDown,
              iconEnd: EditorIcons.positionSizeUp,
              soundStart: "scale_down",
              soundEnd: "scale_up",
              min: 0,
              max: 7,
              part: RenderPart.Face,
              label: data.useAccessibility ? __("Scale") : undefined
            }
          ]
        }
      }
    })
  );
}
