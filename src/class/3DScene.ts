import { _THREE } from "../util/PrepareThree";
const THREE = _THREE();
//@ts-expect-error shhh
import type * as THREE from "three";
// make sure types work with the patched GLTF loader
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import CameraControls from "camera-controls";
import type Mii from "./MiiData";
import { MiiFavoriteColorLookupTable } from "../constants/ColorTables";
import {
  cPantsColorGold,
  cPantsColorGray,
  cPantsColorRed,
  MiiFavoriteFFLColorLookupTable
} from "./3d/shader/fflShaderConst";
import { BodyUpdateType, MiiEditor, RenderPart } from "./MiiEditor";
import { getSoundManager } from "./audio/SoundManager";
import { SparkleParticle } from "./3d/effect/SparkleParticle";
import {
  cleanupLights,
  getShaderMaterialFromShaderType,
  getSimpleMaterialAddLights,
  isShaderMaterial,
  traverseMesh
} from "./3d/shader/ShaderUtils";
import { getSetting } from "../util/SettingsHelper";
import { ShaderType } from "../constants/BodyShaderTypes";
import { getHeadModel, getMaskTex } from "../util/MiiRendering";
import {
  makeExpressionFlag,
  type CharModel
} from "../external/ffl.js/ffl";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";

export enum CameraPosition {
  MiiHead,
  MiiFullBody
}
export enum SetupType {
  Normal,
  Screenshot
}

export class Mii3DScene {
  #camera: THREE.PerspectiveCamera;
  #controls: CameraControls;
  #textureLoader: THREE.TextureLoader;
  #gltfLoader!: GLTFLoader;
  #scene: THREE.Scene;
  #renderer: THREE.WebGLRenderer;
  #parent: HTMLElement;
  charModel!: CharModel | null;
  mii: Mii;
  ready: boolean;
  headReady: boolean;
  mixer!: THREE.AnimationMixer;
  animators: Map<string, (n: number, f: number) => any>;
  animations: Map<string, THREE.AnimationClip>;
  setupType: SetupType;
  #initCallback?: (renderer: THREE.WebGLRenderer) => any;
  type: "m" | "f";
  cameraPan!: boolean;
  shaderOverride: boolean;
  shaderType!: ShaderType;
  editor?: MiiEditor;
  camSetup!: () => void;
  texResolution: number;

  // #composer!: EffectComposer;
  // #pass!: EffectPass;
  // #effect!: OutlineEffect;

  constructor(
    mii: Mii,
    parent: HTMLElement,
    setupType: SetupType = SetupType.Normal,
    initCallback?: (renderer: THREE.WebGLRenderer) => any,
    // shaderOverride uses MeshStandardMaterial
    shaderOverride: boolean = false,
    editor?: MiiEditor
  ) {
    this.animations = new Map();
    this.animators = new Map();
    this.anim = new Map();
    this.#parent = parent;
    this.#scene = new THREE.Scene();
    this.#camera = new THREE.PerspectiveCamera(
      45,
      parent.offsetWidth / parent.offsetHeight,
      0.1,
      1000
    );
    this.ready = false;
    this.headReady = false;
    this.texResolution = 512;
    if (initCallback) this.#initCallback = initCallback;
    this.shaderOverride = shaderOverride;
    this.editor = editor;

    if (setupType === SetupType.Screenshot) {
      this.#renderer = new THREE.WebGLRenderer({
        alpha: true,
        antialias: true,
        preserveDrawingBuffer: true
        // logarithmicDepthBuffer: true,
        // powerPreference: "high-performance",
        // stencil: false,
        // depth: false
      });
      this.texResolution = 1024;
    } else {
      this.#renderer = new THREE.WebGLRenderer({
        alpha: true,
        antialias: true
        // powerPreference: "high-performance",
        // stencil: false,
        // depth: false
      });
    }

    // this.stats = new Stats();
    // document.body.appendChild(this.stats.dom);

    // To fix default materials colors looking washed out,
    // shouldn't affect shader colors
    this.#renderer.outputColorSpace = THREE.LinearSRGBColorSpace;

    this.getRendererElement().classList.add("scene");
    this.setupType = setupType;

    getSetting("shaderType").then((type) => {
      this.shaderType = type;
      this.#gltfLoader = new GLTFLoader();

      this.#gltfLoader.setMeshoptDecoder(MeshoptDecoder);

      this.#scene.environmentIntensity = 0;

      // hack to make the camera focus correctly
      this.focusCamera(CameraPosition.MiiHead, true);
    });

    this.#renderer.setSize(512, 512);
    this.#renderer.setPixelRatio(window.devicePixelRatio);

    CameraControls.install({ THREE });

    this.#controls = new CameraControls(
      this.#camera,
      this.#renderer.domElement
    );
    if (setupType === SetupType.Normal) {
      this.camSetup = async () => {
        const canPan = this.cameraPan !== undefined ? this.cameraPan : false;

        // this.#controls.minAzimuthAngle = -0.6;
        // this.#controls.maxAzimuthAngle = 0.6;
        this.#controls.minAzimuthAngle = -Math.PI;
        this.#controls.maxAzimuthAngle = Math.PI;
        this.#controls.minPolarAngle = 0.98;
        this.#controls.maxPolarAngle = 1.8;

        if (canPan !== true) {
          console.log("canPan is not false:", canPan);
          this.#controls.mouseButtons.left = CameraControls.ACTION.ROTATE;
          this.#controls.mouseButtons.right = CameraControls.ACTION.NONE;
          this.#controls.mouseButtons.wheel = CameraControls.ACTION.DOLLY;
          this.#controls.touches.one = CameraControls.ACTION.TOUCH_ROTATE;
          this.#controls.touches.two = CameraControls.ACTION.TOUCH_DOLLY;
          this.#controls.touches.three = CameraControls.ACTION.NONE;
          this.#controls.enabled = true;
          this.#controls.minDistance = 10;
          this.#controls.maxDistance = 35;
          this.#controls.zoomTo(1);
          this.cameraPan = true;
        } else {
          console.log("canPan is True:", canPan);
          this.#controls.enabled = false;
          this.#controls.minDistance = 60;
          this.#controls.maxDistance = 140;
          this.#controls.dollyTo(380 / 10);
          this.#controls.zoomTo(2.5);
          this.cameraPan = false;
        }
      };
      this.camSetup();
    }

    if (setupType === SetupType.Screenshot) {
      // this.#controls.moveTo(0, 1.5, 0);
      this.#controls.dollyTo(40);
      this.#camera.fov = 30;

      // prevent too much zoom lol
      this.#controls.minDistance = 8;
      this.#controls.maxDistance = 300;
    } else {
      setTimeout(() => {
        this.focusCamera(CameraPosition.MiiHead, true);
      }, 200);
    }

    this.animators.set("cameraControls", (time, delta) => {
      this.#controls.update(delta);
    });

    this.#textureLoader = new THREE.TextureLoader();

    this.mii = mii;

    this.type = this.mii.gender === 0 ? "m" : "f";

    const clock = new THREE.Clock();

    const animate = (time: number) => {
      const delta = clock.getDelta();

      // this.stats.update();
      try {
        // if (this.#composer !== undefined) {
        // this.#composer.render(delta);
        // } else
        this.#renderer.render(this.#scene, this.#camera);
      } catch (e) {
        console.error(e);
      }
      // this is changed so the effect pass doesn't complain about "this" being undefined
      this.animators.forEach(function (f) {
        f(time, delta);
      });
    };

    this.#renderer.setClearAlpha(0);
    this.#renderer.setAnimationLoop(animate);

    this.#camera.aspect = this.#parent.offsetWidth / this.#parent.offsetHeight;
    this.#camera.updateProjectionMatrix();
    this.resize();
  }
  currentPosition!: CameraPosition;
  focusCamera(
    part: CameraPosition,
    force: boolean = false,
    transition: boolean = true,
    onlyReturn: boolean = false
  ) {
    this.#controls.smoothTime = 0.2;

    // don't re-position the camera if it is already in the correct location
    if (this.currentPosition === part && force === false) return;

    this.currentPosition = part;

    const pos = new THREE.Vector3();
    let body = this.#scene.getObjectByName(this.type)!,
      head = this.#scene.getObjectByName("MiiHead");

    const rotation = 0;

    if (part === CameraPosition.MiiFullBody) {
      if (body !== undefined && head !== undefined) {
        const box = new THREE.Box3().setFromObject(head);
        pos.y = box.max.y / 2;
      }
      if (onlyReturn === false) {
        let minInput = 0,
          maxInput = 127,
          minOutput = 38,
          maxOutput = 40;
        this.#controls.moveTo(pos.x, pos.y, pos.z, transition);
        this.#controls.rotateTo(rotation, Math.PI / 2, transition);
        if (this.cameraPan === false) {
          minOutput = 80;
          maxOutput = 96;
        }
        this.#controls.dollyTo(
          minOutput +
            ((this.mii.height - minInput) / (maxInput - minInput)) *
              (maxOutput - minOutput),
          transition
        );
      }
      return pos;
    } else if (part === CameraPosition.MiiHead) {
      switch (this.setupType) {
        case SetupType.Normal:
          if (body !== undefined) {
            const box = new THREE.Box3().setFromObject(body);
            pos.y = box.max.y - box.min.y;
          }
          if (onlyReturn === false) {
            this.#controls.moveTo(pos.x, pos.y + 2, pos.z, transition);
            this.#controls.rotateTo(rotation, Math.PI / 2, transition);
            this.#controls.dollyTo(25, transition);
            if (this.cameraPan === false) {
              this.#controls.moveTo(pos.x, pos.y + 1.75, pos.z, transition);
              this.#controls.dollyTo(65, transition);
            }
          }
          return pos;
        case SetupType.Screenshot:
          if (this.getHead() !== undefined) {
            const box = new THREE.Box3().setFromObject(this.getHead()!);
            pos.y = box.max.y - box.min.y;
          }
          this.#controls.moveTo(pos.x, pos.y + 1.75, pos.z, transition);
          this.#controls.rotateTo(rotation, Math.PI / 2, transition);
          this.#controls.dollyTo(30, transition);
          break;
      }
    }
  }
  focusCameraUpdate() {
    if (this.ready) this.camSetup();
    if (this.anim)
      switch (this.cameraPan) {
        case true:
          for (const [_, anim] of this.anim) {
            anim.timeScale = 0.5;
          }
          break;
        case false:
          for (const [_, anim] of this.anim) {
            anim.reset();
            anim.timeScale = 0;
          }
          break;
      }
    this.focusCamera(this.currentPosition, true, false);
  }
  private finishTimer?: ReturnType<typeof setTimeout>;
  playEndingAnimation() {
    if (this.finishTimer) return;
    const previous = this.currentPosition;
    this.focusCamera(CameraPosition.MiiFullBody, true);
    this.traverseAddFaceMaterial(this.getHead()! as THREE.Mesh, 1);
    this.swapAnimation("Finish");
    getSoundManager().playSound("finish");
    this.finishTimer = setTimeout(() => {
      this.stopEndingAnimation();
      this.focusCamera(previous, true);
    }, 1500);
  }
  stopEndingAnimation() {
    if (!this.finishTimer) return;
    clearTimeout(this.finishTimer);
    this.finishTimer = undefined;
    this.swapAnimation("Wait");
    this.traverseAddFaceMaterial(this.getHead()! as THREE.Mesh);
  }
  resize(
    width: number = this.#parent.offsetWidth,
    height: number = this.#parent.offsetHeight
  ) {
    this.resizeRendererToDisplaySize(width, height);

    // adjust ui depending on screen size
    let zoomValue = 1,
      widescreen = window.innerWidth > 960,
      is2DMode = !this.cameraPan;
    switch (this.currentPosition) {
      case CameraPosition.MiiHead:
        if (is2DMode) zoomValue = widescreen ? 2.5 : 3.25;
        else zoomValue = widescreen ? 1 : 1.25;
        break;
      case CameraPosition.MiiFullBody:
        if (is2DMode) zoomValue = widescreen ? 2.5 : 3.25;
        else zoomValue = 1;
        break;
    }

    if (this.setupType !== SetupType.Screenshot) {
      this.#controls.zoomTo(zoomValue, true);
    } else this.#controls.zoomTo(1);
  }
  // copied from three.js manual code lol
  resizeRendererToDisplaySize(width: number, height: number) {
    if (!width || !height) return;
    this.#camera.aspect = width / height;
    this.#camera.updateProjectionMatrix();
    this.#renderer.setSize(width, height, false);
  }
  preparing!: boolean;
  async init() {
    if (this.ready) return;
    if (this.preparing) return;
    this.preparing = true;
    this.ready = false;
    this.getRendererElement().style.opacity = "0";
    await this.#addBody();

    this.swapAnimation("Wait", true);
    this.ready = true;
    this.preparing = false;
    this.resize();
    await this.updateBody(BodyUpdateType.ClothingUpdate);
    if (this.setupType === SetupType.Screenshot) {
      this.#initCallback && this.#initCallback(this.#renderer);
      this.resize();
      requestAnimationFrame(() => {
        this.resize();
      });
      setTimeout(() => {
        this.resize();
      }, 0);
    } else {
      // weird hacky fix to correct the camera position at startup
      this.resize();
      setTimeout(() => {
        this.resize();
        this.focusCamera(this.currentPosition ?? CameraPosition.MiiHead, true, false);
      }, 500);
    }

    // this.#scene.fog = new THREE.FogExp2(0xff0000, 1);
    // let a = new THREE.PlaneGeometry(50, 50);
    // let m = new THREE.Mesh(
    //   a,
    //   new FFLShaderMaterial({
    //     color: new THREE.Color(0x00ff00),
    //     modulateMode: 0,
    //     modulateType: 0
    //   }) as any
    // );
    // m.rotation.set(-(Math.PI / 2), 0, 0);
    // this.#scene.add(m);
  }
  getRendererElement() {
    return this.#renderer.domElement;
  }
  anim!: Map<"m" | "f", THREE.AnimationAction>;
  currentAnim!: string;
  initAnimation(mesh: THREE.Object3D, id: string) {
    console.debug("playAnimation() called:", mesh, id);

    // weird hack to prevent random crash
    if (this.mixer === undefined)
      this.mixer = new THREE.AnimationMixer(this.#scene.getObjectByName("m")!);

    this.animators.set(id, (_time, delta) => {
      try {
        this.mixer.update(delta);
      } catch (e) {
        console.warn(e);
      }
    });
  }
  swapAnimation(newAnim: string, force: boolean = false) {
    if (newAnim === this.currentAnim) return;
    console.debug("swapAnimation() called:", newAnim);
    if (force !== true) {
      for (const [_, anim] of this.anim) {
        anim.fadeOut(0.2);
      }
    } else {
      for (const [_, anim] of this.anim) {
        anim.fadeOut(0).reset().stop();
      }
    }
    this.currentAnim = newAnim;
    let x: ("m" | "f")[] = ["m", "f"];
    for (const key of x) {
      let clip;

      try {
        clip = this.mixer.clipAction(
          this.animations.get(`${key}-${newAnim}`)!,
          this.#scene.getObjectByName(key)
        );
      } catch (e) {
        return;
      }
      this.anim.set(key, clip);
      this.anim
        .get(key)!
        .reset()
        .setEffectiveTimeScale(1)
        .setEffectiveWeight(1);

      // hack to prevent anim from being sped up
      if (newAnim === "Wait") {
        setTimeout(() => {
          this.anim.get(key)!.timeScale = 0.5;
        }, 33.33);
      }
      if (newAnim === "Finish") {
        setTimeout(() => {
          this.anim.get(key)!.timeScale = 0.8;
        }, 33.33);
      }

      if (force === false) {
        this.anim.get(key)!.fadeIn(0.2).play();
      } else {
        this.anim.get(key)!.play();
      }

      this.anim.get(key)!.timeScale = 1;
    }
  }
  async #addBody() {
    console.log("addBody()");
    const setupMiiBody = async (path: string, type: "m" | "f") => {
      const glb = await this.#gltfLoader.loadAsync(path);

      const clips = glb.animations;

      let armature = glb.scene.getObjectByName(type)!;

      this.mixer = new THREE.AnimationMixer(armature);
      for (const anim of clips) {
        this.animations.set(`${type}-${anim.name}`, anim);
      }

      glb.scene.name = `${type}-body-root`;

      // RAF WAS HERE
      this.#scene.add(glb.scene);

      // attempt to solve weird animations not working issue
      this.initAnimation(glb.scene.getObjectByName(type)!, `animation-${type}`);

      // Add materials to body and legs
      const gBodyMesh = glb.scene.getObjectByName(
        `body_${type}`
      )! as THREE.Mesh;
      gBodyMesh.geometry.userData = {
        cullMode: 1,
        modulateColor: MiiFavoriteFFLColorLookupTable[this.mii.favoriteColor],
        modulateMode: 0,
        modulateType: 9
      };
      if (this.shaderOverride)
        // Override material with a MeshStandardMaterial
        gBodyMesh.material = new THREE.MeshStandardMaterial({
          roughness: 1,
          metalness: 1,
          color: MiiFavoriteColorLookupTable[this.mii.favoriteColor]
        });
      // adds shader material
      else traverseMesh(gBodyMesh, this.shaderType);

      const gHandsMesh = glb.scene.getObjectByName(
        `hands_${type}`
      )! as THREE.Mesh;
      if (gHandsMesh) {
        gHandsMesh.geometry.userData = {
          cullMode: 1,
          modulateColor: MiiFavoriteFFLColorLookupTable[this.mii.favoriteColor],
          modulateMode: 0,
          modulateType: 9
        };
        if (this.shaderOverride)
          gHandsMesh.material = new THREE.MeshStandardMaterial({
            roughness: 1,
            metalness: 1,
            color: MiiFavoriteColorLookupTable[this.mii.favoriteColor]
          });
        // adds shader material
        else {
          traverseMesh(gHandsMesh, this.shaderType);
        }
      }

      const gLegsMesh = glb.scene.getObjectByName(
        `legs_${type}`
      )! as THREE.Mesh;
      gLegsMesh.geometry.userData = {
        cullMode: 1,
        modulateColor: cPantsColorGray,
        modulateMode: 0,
        modulateType: 10
      };
      if (this.shaderOverride)
        gLegsMesh.material = new THREE.MeshStandardMaterial({
          metalness: 1,
          roughness: 1,
          color: new THREE.Color(
            this.getPantsColor()[0],
            this.getPantsColor()[1],
            this.getPantsColor()[2]
          )
        });
      // adds shader material
      else traverseMesh(gLegsMesh, this.shaderType);

      if (this.#scene.getObjectByName("m"))
        this.#scene.getObjectByName("m")!.visible = false;
      if (this.#scene.getObjectByName("f"))
        this.#scene.getObjectByName("f")!.visible = false;

      glb.scene.rotation.set(0, 0, 0);
      console.log(`setupBody("${path}", "${type}")`);
    };

    const bodyModel = (await getSetting("bodyModel")) as string;

    const loaders = [
      setupMiiBody(`./assets/models/miiBodyM_${bodyModel}.glb`, "m"),
      setupMiiBody(`./assets/models/miiBodyF_${bodyModel}.glb`, "f")
    ];

    await Promise.all(loaders);

    console.log("READY");
  }
  getShirtColor() {
    return MiiFavoriteFFLColorLookupTable[this.mii.favoriteColor];
  }
  getPantsColor() {
    if (this.mii.special) {
      return cPantsColorGold;
    }
    if (this.mii.favorite) {
      return cPantsColorRed;
    }
    return cPantsColorGray;
  }
  async updateBody(updateType: BodyUpdateType = BodyUpdateType.None) {
    if (!this.ready) return;
    this.resize();

    this.type = this.mii.gender === 0 ? "m" : "f";

    const bodyM = this.#scene.getObjectByName("m-body-root");
    const bodyF = this.#scene.getObjectByName("f-body-root");
    if (!bodyM) return;
    if (!bodyF) return;

    const build = this.mii.build;
    const height = this.mii.height;

    // Keep the original scaleApply factors used by the default body.
    const x = (build * (height * 0.003671875 + 0.4)) / 128 + height * 0.001796875 + 0.4;
    const y = height * 0.006015625 + 0.5;
    const makeHeadBoneUpdate = (body: THREE.Object3D) => {
      const quaternion = new THREE.Quaternion();
      const scale = new THREE.Vector3();
      return () => {
        let headBone = body.getObjectByName("head") as THREE.Bone;
        if (headBone === undefined)
          headBone = body.getObjectByName("Head") as THREE.Bone;

        if (!headBone) return;
        headBone.updateMatrixWorld(true);

        // Extract the position and rotation from the matrix
        const position = new THREE.Vector3();

        headBone.matrixWorld.decompose(position, quaternion, scale);
        if (this.#scene.getObjectByName("MiiHead")!) {
          // Set the head model's position and rotation
          this.#scene.getObjectByName("MiiHead")!.position.copy(position);
          this.#scene
            .getObjectByName("MiiHead")!
            .setRotationFromQuaternion(quaternion);
          this.#scene.getObjectByName("MiiHead")!.position.y += 0.1;
        }
      };
    };

    const body = this.type === "m" ? bodyM : bodyF;
    bodyM.getObjectByName("m")!.visible = this.type === "m";
    bodyF.getObjectByName("f")!.visible = this.type === "f";
    this.animators.set("head_bone", makeHeadBoneUpdate(body));
    body.scale.set(x, y, x);

    if (updateType === BodyUpdateType.ClothingUpdate) {
      const Material = await getShaderMaterialFromShaderType(this.shaderType);
      const shader = await isShaderMaterial(this.shaderType);
      for (const part of ["body", "legs"]) {
        const mesh = body.getObjectByName(`${part}_${this.type}`)! as THREE.Mesh;
        const color = part === "body" ? this.getShirtColor() : this.getPantsColor();
        (mesh.material as THREE.Material).dispose();
        mesh.material = new Material({
          color: new THREE.Color(color[0], color[1], color[2]),
          ...(shader ? { modulateMode: 0, modulateType: part === "body" ? 9 : 10 } : {})
        });
      }
    }

    // Update camera smoothly when body scaling is changed in the editor
    if (updateType === BodyUpdateType.RepositionCamera)
      requestAnimationFrame(() => {
        this.focusCamera(this.currentPosition, true, true, false);
      });
    else
      requestAnimationFrame(() => {
        this.resize();
      });
  }
  debugGetScene() {
    return this.#scene;
  }
  fadeIn() {
    if (this.setupType === SetupType.Normal) {
      this.getRendererElement().style.opacity = "0";
      setTimeout(() => {
        this.getRendererElement().style.opacity = "1";
      }, 500);
    } else {
      // Screenshot mode only
      this.getRendererElement().style.opacity = "1";
    }
  }
  async updateMiiHead(renderPart: RenderPart = RenderPart.Head) {
    if (!this.ready) {
      console.log("first time loading head");
    }
    let head = this.#scene.getObjectsByProperty("name", "MiiHead");

    switch (renderPart) {
      case RenderPart.Head:
        try {
          const GLB = await getHeadModel(this.mii, this.getRenderer(), "NORMAL", this.texResolution);
          GLB.scene.name = "MiiHead";
          var headScale = 0.14;
          GLB.scene.scale.set(headScale, headScale, headScale);

          // enable shader on head
          if (head) {
            // if (this.#effect !== undefined)
            //   head.forEach((h) =>
            //     h.traverse((n) => {
            //       if (!(n as THREE.Mesh).isMesh) return;
            //       this.#effect.selection.delete(n);
            //     })
            //   );

            this.#scene.remove(...head);
            // hack to force remove head anyways
            this.#scene
              .getObjectsByProperty("name", "MiiHead")
              .forEach((obj) => {
                obj.parent!.remove(obj);
              });
          }
          console.debug("Adding head to scene");
          this.resize();

          this.#scene.add(GLB.scene);

          let lights = await getSimpleMaterialAddLights(this.shaderType);
          cleanupLights(this.#scene);
          if (lights) {
            lights(this.#scene);
          }

          // else {
          //   this.#pastCharModel = (GLB as any).CharModel;
          // }

          console.debug("Traversing shader now");

          const body = this.#scene.getObjectByName(this.type)!;

          let headBone = body.getObjectByName("head") as THREE.Bone;
          if (headBone === undefined)
            headBone = body.getObjectByName("Head") as THREE.Bone;

          if (!headBone) return;
          headBone.updateMatrixWorld(true);

          // Extract the position and rotation from the matrix
          const position = new THREE.Vector3();
          const quaternion = new THREE.Quaternion();
          const scale = new THREE.Vector3();

          headBone.matrixWorld.decompose(position, quaternion, scale);
          if (GLB.scene) {
            // Set the head model's position and rotation
            GLB.scene.position.copy(position);
            GLB.scene.setRotationFromQuaternion(quaternion);
            console.debug("Positioning head to body");
            // GLB.scene.rotation.x -= Math.PI / 2;
          }

          this.charModel?.dispose();
          this.charModel = (GLB as any).CharModel;
        } catch (error) {
          console.error(error);
          throw error;
        }
        break;
      case RenderPart.Face:
        for (const h of head) this.traverseAddFaceMaterial(h as THREE.Mesh);
        break;
    }

    if (this.headReady === false) this.fadeIn();
    this.headReady = true;
    // await this.updateBody();
    this.resize();
  }

  particles!: SparkleParticle[];
  lastSparkleTime!: number;
  sparkle() {
    if (!this.particles) this.particles = [];
    if (!this.lastSparkleTime) this.lastSparkleTime = 0;
    if (performance.now() - this.lastSparkleTime < 150) {
      return;
    }

    this.lastSparkleTime = performance.now();
    // remove all previous sparkles lol
    // this.animators
    //   .keys()
    //   .filter((p) => p.startsWith("particle_"))
    //   .forEach((key) => this.animators.delete(key));

    this.#textureLoader.load("./assets/images/star.png", (texture) => {
      const pos = new THREE.Vector3();
      const box = new THREE.Box3();
      if (this.#scene.getObjectByName("MiiHead") !== undefined) {
        this.#scene.getObjectByName("MiiHead")!.getWorldPosition(pos);
        box.setFromObject(this.#scene.getObjectByName("MiiHead")!);
      }
      let particle = new SparkleParticle(
        this.#scene,
        new THREE.Vector3(0, pos.y + box.min.y / 2, 2),
        texture
      );
      this.particles.push(particle);
      this.animators.set("particle_" + performance.now(), (_t, delta) =>
        particle.update(delta)
      );
      setTimeout(() => {
        this.particles.forEach((p, i) => {
          p.dispose();
        });
        this.particles = [];
        Array.from(this.animators.keys())
          .filter((p) => p.startsWith("particle_"))
          .forEach((key) => {
            this.animators.delete(key);
          });
      }, 1000);
    });
  }
  getHead() {
    return this.#scene.getObjectByName("MiiHead");
  }
  private faceRevision = 0;
  private async traverseAddFaceMaterial(node: THREE.Mesh, expression = 0) {
    const revision = ++this.faceRevision;
    const { img, model } = await getMaskTex(
      this.mii, this.getRenderer(), makeExpressionFlag(expression)
    );
    model.dispose();
    if (revision !== this.faceRevision || node !== this.getHead()) {
      img.dispose();
      return;
    }
    img.flipY = false;
    this.#renderer.initTexture(img);
    node.traverse(child => {
      const mesh = child as THREE.Mesh;
      if (!mesh.isMesh || mesh.geometry.userData.modulateType !== 6) return;
      const material = mesh.material as THREE.MeshBasicMaterial;
      if (material.map instanceof THREE.DataTexture) material.map?.dispose();
      material.map = img;
      material.transparent = true;
    });
  }

  // screenshot mode helper utils
  // also used for debugging
  getCamera() {
    return this.#camera;
  }
  getControls() {
    return this.#controls;
  }
  getScene() {
    return this.#scene;
  }
  getRenderer() {
    return this.#renderer;
  }

  shutdown() {
    // this.stats.dom.parentElement!.removeChild(this.stats.dom);
    // this.stats.end();
    Array.from(this.animators.keys()).forEach((k) => {
      this.animators.delete(k);
    });
  }
}
