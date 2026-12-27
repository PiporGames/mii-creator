import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import type Mii from "../class/MiiData";
import { getHeadModel } from "../util/MiiRendering";
import {
  getShaderMaterialFromShaderType, getSimpleMaterialAddLights, isShaderMaterial
} from "../class/3d/shader/ShaderUtils";
import { MiiFavoriteFFLColorLookupTable } from "../class/3d/shader/fflShaderConst";

export class MiiPortraits {
  private renderer?: THREE.WebGLRenderer;
  private readonly loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  private readonly bodies = new Map<number, Promise<THREE.Group>>();

  private body(gender: number) {
    let body = this.bodies.get(gender);
    if (!body) {
      body = this.loader.loadAsync(`./assets/models/miiBody${gender ? "F" : "M"}_wiiu.glb`)
        .then(({ scene, animations }) => {
          const wait = animations.find(clip => clip.name === "Wait");
          if (wait) {
            const mixer = new THREE.AnimationMixer(scene);
            mixer.clipAction(wait).play();
            mixer.update(0);
          }
          scene.scale.setScalar(0.85);
          scene.updateMatrixWorld(true);
          return scene;
        });
      this.bodies.set(gender, body);
    }
    return body;
  }

  async draw(mii: Mii) {
    if (!this.renderer) {
      this.renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
      this.renderer.setSize(240, 240);
      this.renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
    }
    const renderer = this.renderer;
    const { scene: head, CharModel } = await getHeadModel(mii, renderer, "NORMAL", 256);
    let torso: THREE.Mesh | undefined;
    let previous: THREE.Material | THREE.Material[] | undefined;
    let shirt: THREE.Material | undefined;
    try {
      const scene = new THREE.Scene();
      const body = await this.body(mii.gender);
      const bone = body.getObjectByName("head") ?? body.getObjectByName("Head");
      torso = body.getObjectByName(mii.gender ? "body_f" : "body_m") as THREE.Mesh;
      if (bone && torso) {
        head.scale.setScalar(0.14);
        bone.getWorldPosition(head.position);
        head.position.y += 0.1;
        const Material = await getShaderMaterialFromShaderType();
        const [r, g, b] = MiiFavoriteFFLColorLookupTable[mii.favoriteColor];
        shirt = new Material({
          color: new THREE.Color(r, g, b),
          ...(await isShaderMaterial() ? { modulateMode: 0, modulateType: 9 } : {})
        });
        previous = torso.material;
        torso.material = shirt!;
        scene.add(body);
      }
      scene.add(head);
      (await getSimpleMaterialAddLights())?.(scene);
      const box = new THREE.Box3().setFromObject(head);
      const center = box.getCenter(new THREE.Vector3());
      const size = box.getSize(new THREE.Vector3());
      center.y -= size.y * 0.13;
      const half = Math.max(size.x, size.y) * 0.66;
      const distance = Math.max(size.x, size.y, size.z) * 3;
      const camera = new THREE.OrthographicCamera(-half, half, half, -half, 0.01, distance * 2);
      camera.position.set(center.x, center.y, center.z + distance);
      camera.lookAt(center);
      renderer.render(scene, camera);
      return renderer.domElement.toDataURL();
    } finally {
      if (torso && previous) torso.material = previous;
      shirt?.dispose();
      CharModel.dispose();
    }
  }
}
