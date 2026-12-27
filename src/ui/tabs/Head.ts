import {
  FeatureSetType,
  MiiPagedFeatureSet
} from "../components/MiiPagedFeatureSet";
import EditorIcons from "../../constants/EditorIcons";
import { MiiSkinColorTable } from "../../constants/ColorTables";
import { faceTextures } from "../../class/struct/RFLStoreData";
import type { TabRenderInit } from "../../constants/TabRenderType";
import { ArrayNum } from "../../util/Numbers";
import { BodyUpdateType, RenderPart } from "../../class/MiiEditor";
import { _ } from "../../util/Lang";
const __ = _();

export function HeadTab(data: TabRenderInit) {
  data.container.append(
    MiiPagedFeatureSet({
      mii: data.mii,
      onChange: data.callback,
      entries: {
        facelineType: {
          label: data.useAccessibility ? __("Shape") : EditorIcons.face,
          items: ArrayNum(8).map((k) => ({
            type: FeatureSetType.Icon,
            value: k,
            icon: data.icons.face[k],
            part: RenderPart.Head,
            bodyUpdateType: BodyUpdateType.None
          }))
        },
        faceTex: {
          label: data.useAccessibility ? __("Features") : EditorIcons.face_wrinkles,
          items: faceTextures.map(([make, wrinkle], k) => ({
            type: FeatureSetType.Icon,
            value: k,
            icon: wrinkle ? data.icons.wrinkles[wrinkle] : data.icons.makeup[make],
            part: RenderPart.Head
          }))
        },
        facelineColor: {
          label: data.useAccessibility ? __("Color") : EditorIcons.color,
          items: ArrayNum(6).map((k) => ({
              type: FeatureSetType.Icon,
              value: k,
              color: MiiSkinColorTable[k],
              part: RenderPart.Head,
              bodyUpdateType: BodyUpdateType.ClothingUpdate
          }))
        }
      }
    })
  );
}
