import * as THREE from "three";
import type { Clip, ThreeType } from "../types";
import type { MediaPool } from "./mediaPool";
import { fontString, wrapLines } from "./text";
import { defaultTextStyle } from "../defaults";
import { ease } from "./text";

export const THREE_PRESETS: { id: ThreeType; label: string; desc: string; needsImages?: boolean; hasText?: boolean }[] = [
  { id: "3d-title", label: "3D Extruded Title", desc: "Deep extruded title that swings in 3D", hasText: true },
  { id: "3d-title-flyin", label: "3D Fly-in Title", desc: "Title flies from the distance and lands", hasText: true },
  { id: "3d-title-orbit", label: "3D Orbit Title", desc: "Title rotates a full 360°", hasText: true },
  { id: "spinning-logo", label: "Spinning Logo Coin", desc: "Your logo on a spinning metallic coin", needsImages: true },
  { id: "rotating-cube", label: "Photo Cube", desc: "Rotating cube wrapped with your photos", needsImages: true },
  { id: "photo-carousel", label: "3D Photo Carousel", desc: "Photos orbit in a 3D ring", needsImages: true },
  { id: "3d-photo-tilt", label: "3D Photo Tilt", desc: "Photo floats and tilts in perspective", needsImages: true },
  { id: "starfield-3d", label: "Warp Starfield", desc: "Hyperspace star tunnel" },
  { id: "floating-shapes", label: "Floating 3D Shapes", desc: "Glossy shapes drifting in space" },
];

interface Built {
  key: string;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  update: (lt: number, dur: number) => void;
  dispose: () => void;
}

let renderer: THREE.WebGLRenderer | null = null;
const cache = new Map<string, Built>();

function getRenderer(w: number, h: number) {
  if (!renderer) {
    const canvas = document.createElement("canvas");
    renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(1);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
  }
  const c = renderer.domElement;
  if (c.width !== w || c.height !== h) renderer.setSize(w, h, false);
  return renderer;
}

function textTexture(clip: Clip, W: number) {
  const s = clip.textStyle || defaultTextStyle();
  const text = (s.uppercase ? (clip.text || "").toUpperCase() : clip.text || "") || " ";
  const scale = 2; // supersample
  const meas = document.createElement("canvas").getContext("2d")!;
  meas.font = fontString(s, s.size * scale);
  const lines = wrapLines(meas, text, W * s.maxWidth * scale);
  const lineH = s.size * scale * 1.15;
  const tw = Math.ceil(Math.max(...lines.map((l) => meas.measureText(l).width)) + s.size * scale * 0.6);
  const th = Math.ceil(lines.length * lineH + s.size * scale * 0.5);
  const c = document.createElement("canvas");
  c.width = tw;
  c.height = th;
  const g = c.getContext("2d")!;
  g.font = meas.font;
  g.textAlign = "center";
  g.textBaseline = "middle";
  const grad = g.createLinearGradient(0, 0, 0, th);
  grad.addColorStop(0, s.color);
  grad.addColorStop(1, s.gradient || clip.threeColor || s.color);
  g.fillStyle = grad;
  lines.forEach((l, i) => g.fillText(l, tw / 2, s.size * scale * 0.25 + (i + 0.5) * lineH));
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return { tex, aspect: tw / th, pxH: th / scale };
}

function imageTexture(img: HTMLImageElement | null) {
  if (!img) {
    const c = document.createElement("canvas");
    c.width = c.height = 4;
    const g = c.getContext("2d")!;
    g.fillStyle = "#444";
    g.fillRect(0, 0, 4, 4);
    const t = new THREE.CanvasTexture(c);
    return { tex: t, aspect: 1 };
  }
  const t = new THREE.Texture(img);
  t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return { tex: t, aspect: img.naturalWidth / img.naturalHeight };
}

function build(clip: Clip, W: number, H: number, pool: MediaPool, key: string): Built {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(40, W / H, 0.1, 200);
  camera.position.set(0, 0, 10);
  const visH = 2 * 10 * Math.tan((20 * Math.PI) / 180); // world units visible at z=0
  const disposables: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(x: T) => (disposables.push(x), x);
  const c1 = new THREE.Color(clip.threeColor || "#d4af37");
  const c2 = new THREE.Color(clip.threeColor2 || "#3b1d00");
  let update: Built["update"] = () => {};

  const type = clip.three!;
  if (type.startsWith("3d-title")) {
    const { tex, aspect, pxH } = textTexture(clip, W);
    track(tex);
    const h = (pxH / H) * visH * (clip.transform.scale || 1);
    const w = h * aspect;
    const geo = track(new THREE.PlaneGeometry(w, h));
    const group = new THREE.Group();
    const layers = 28;
    const depth = h * 0.22;
    for (let i = 0; i < layers; i++) {
      const isFront = i === layers - 1;
      const m = track(
        new THREE.MeshBasicMaterial({
          map: tex,
          transparent: true,
          alphaTest: 0.05,
          color: isFront ? new THREE.Color("#ffffff") : c2.clone().lerp(new THREE.Color("#000"), 0.4 * (1 - i / layers)),
          side: THREE.DoubleSide,
          depthWrite: true,
        }),
      );
      const mesh = new THREE.Mesh(geo, m);
      mesh.position.z = -depth + (i / (layers - 1)) * depth;
      group.add(mesh);
    }
    // shine sweep on the front face
    const shineMat = track(
      new THREE.MeshBasicMaterial({ map: tex, transparent: true, color: 0xffffff, blending: THREE.AdditiveBlending, opacity: 0 }),
    );
    const shine = new THREE.Mesh(geo, shineMat);
    shine.position.z = 0.001;
    group.add(shine);
    group.position.set((clip.transform.x / H) * visH, (-clip.transform.y / H) * visH, 0);
    scene.add(group);
    update = (lt, dur) => {
      const pin = Math.min(1, lt / 1.2);
      const pout = Math.max(0, (lt - (dur - 0.6)) / 0.6);
      shineMat.opacity = Math.max(0, Math.sin(((lt % 3) / 3) * Math.PI)) * 0.35;
      if (type === "3d-title") {
        const e = ease.outBack(pin);
        group.scale.setScalar(Math.max(0.001, e * (1 - pout)));
        group.rotation.y = Math.sin(lt * 0.9) * 0.45 + (1 - pin) * 1.2;
        group.rotation.x = Math.sin(lt * 0.6) * 0.12;
      } else if (type === "3d-title-flyin") {
        const e = ease.outCubic(pin);
        group.position.z = -60 * (1 - e) + pout * 12;
        group.rotation.x = (1 - e) * Math.PI * 2;
        group.rotation.y = Math.sin(lt * 0.7) * 0.25;
        group.scale.setScalar(1);
        group.children.forEach((m) => (((m as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = 1 - pout));
      } else {
        group.rotation.y = lt * 1.4;
        group.rotation.x = Math.sin(lt) * 0.15;
        group.scale.setScalar(ease.outCubic(pin) * (1 - pout) + 0.001);
      }
    };
  } else if (type === "spinning-logo") {
    const img = clip.threeMediaIds?.[0] ? pool.image(clip.threeMediaIds[0]) : null;
    const { tex } = imageTexture(img);
    track(tex);
    const r = visH * 0.22 * clip.transform.scale;
    const geo = track(new THREE.CylinderGeometry(r, r, r * 0.16, 96));
    const rim = track(new THREE.MeshStandardMaterial({ color: c1, metalness: 0.9, roughness: 0.25 }));
    const face = track(new THREE.MeshStandardMaterial({ map: tex, metalness: 0.2, roughness: 0.4 }));
    const coin = new THREE.Mesh(geo, [rim, face, face]);
    coin.rotation.x = Math.PI / 2;
    const g = new THREE.Group();
    g.add(coin);
    g.position.set((clip.transform.x / H) * visH, (-clip.transform.y / H) * visH, 0);
    scene.add(g);
    scene.add(new THREE.AmbientLight(0xffffff, 1.2));
    const dl = new THREE.DirectionalLight(0xffffff, 2.5);
    dl.position.set(3, 4, 6);
    scene.add(dl);
    const pl = new THREE.PointLight(c1, 30, 30);
    pl.position.set(-4, -2, 5);
    scene.add(pl);
    update = (lt, dur) => {
      const pin = Math.min(1, lt / 0.8);
      const pout = Math.max(0, (lt - (dur - 0.5)) / 0.5);
      g.scale.setScalar(Math.max(0.001, ease.outBack(pin) * (1 - pout)));
      g.rotation.y = lt * 2.2;
      g.position.y = (-clip.transform.y / H) * visH + Math.sin(lt * 1.5) * 0.08;
    };
  } else if (type === "rotating-cube") {
    const ids = clip.threeMediaIds || [];
    const mats = Array.from({ length: 6 }, (_, i) => {
      const img = ids.length ? pool.image(ids[i % ids.length]) : null;
      const { tex } = imageTexture(img);
      track(tex);
      return track(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.5 }));
    });
    const s = visH * 0.3 * clip.transform.scale;
    const cube = new THREE.Mesh(track(new THREE.BoxGeometry(s, s, s)), mats);
    cube.position.set((clip.transform.x / H) * visH, (-clip.transform.y / H) * visH, 0);
    scene.add(cube);
    scene.add(new THREE.AmbientLight(0xffffff, 1.6));
    const dl = new THREE.DirectionalLight(0xffffff, 2);
    dl.position.set(2, 3, 5);
    scene.add(dl);
    update = (lt, dur) => {
      const pin = Math.min(1, lt / 0.8);
      const pout = Math.max(0, (lt - (dur - 0.5)) / 0.5);
      cube.scale.setScalar(Math.max(0.001, ease.outBack(pin) * (1 - pout)));
      cube.rotation.y = lt * 0.9;
      cube.rotation.x = 0.35 + Math.sin(lt * 0.6) * 0.25;
    };
  } else if (type === "photo-carousel") {
    const ids = clip.threeMediaIds?.length ? clip.threeMediaIds : [];
    const n = Math.max(ids.length, 4);
    const group = new THREE.Group();
    const R = visH * 0.38 * clip.transform.scale;
    for (let i = 0; i < n; i++) {
      const img = ids.length ? pool.image(ids[i % ids.length]) : null;
      const { tex, aspect } = imageTexture(img);
      track(tex);
      const h = visH * 0.3 * clip.transform.scale;
      const m = new THREE.Mesh(
        track(new THREE.PlaneGeometry(h * Math.min(aspect, 1.4), h)),
        track(new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide })),
      );
      const a = (i / n) * Math.PI * 2;
      m.position.set(Math.sin(a) * R, 0, Math.cos(a) * R);
      m.rotation.y = a;
      group.add(m);
    }
    group.position.y = (-clip.transform.y / H) * visH;
    scene.add(group);
    update = (lt) => {
      group.rotation.y = lt * 0.5;
      group.rotation.x = 0.12;
    };
  } else if (type === "3d-photo-tilt") {
    const img = clip.threeMediaIds?.[0] ? pool.image(clip.threeMediaIds[0]) : null;
    const { tex, aspect } = imageTexture(img);
    track(tex);
    const h = visH * 0.55 * clip.transform.scale;
    const w = h * aspect;
    const frame = new THREE.Mesh(track(new THREE.BoxGeometry(w * 1.04, h * 1.04, 0.06)), track(new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.6 })));
    const photo = new THREE.Mesh(track(new THREE.PlaneGeometry(w, h)), track(new THREE.MeshBasicMaterial({ map: tex })));
    photo.position.z = 0.035;
    const g = new THREE.Group();
    g.add(frame, photo);
    g.position.set((clip.transform.x / H) * visH, (-clip.transform.y / H) * visH, 0);
    scene.add(g, new THREE.AmbientLight(0xffffff, 1.5));
    const dl = new THREE.DirectionalLight(0xffffff, 1.5);
    dl.position.set(-3, 3, 6);
    scene.add(dl);
    update = (lt, dur) => {
      const pin = ease.outCubic(Math.min(1, lt / 1));
      const pout = Math.max(0, (lt - (dur - 0.5)) / 0.5);
      g.rotation.y = Math.sin(lt * 0.8) * 0.35;
      g.rotation.x = Math.cos(lt * 0.6) * 0.18;
      g.position.z = -8 * (1 - pin) - pout * 10;
    };
  } else if (type === "starfield-3d") {
    const n = 2500;
    const pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 40;
      pos[i * 3 + 1] = (Math.random() - 0.5) * 40;
      pos[i * 3 + 2] = -Math.random() * 100;
    }
    const geo = track(new THREE.BufferGeometry());
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const base = pos.slice();
    const mat = track(new THREE.PointsMaterial({ color: c1.getHex() === 0xd4af37 ? 0xffffff : c1, size: 0.12, transparent: true }));
    scene.add(new THREE.Points(geo, mat));
    update = (lt) => {
      const arr = geo.attributes.position.array as Float32Array;
      for (let i = 0; i < n; i++) {
        let z = base[i * 3 + 2] + lt * 30;
        z = ((z % 100) + 100) % 100 - 92;
        arr[i * 3 + 2] = z;
      }
      geo.attributes.position.needsUpdate = true;
    };
  } else if (type === "floating-shapes") {
    const geos = [new THREE.IcosahedronGeometry(0.6, 0), new THREE.TorusGeometry(0.5, 0.2, 24, 64), new THREE.OctahedronGeometry(0.6), new THREE.TorusKnotGeometry(0.4, 0.14, 100, 16)].map(track);
    const shapes: THREE.Mesh[] = [];
    for (let i = 0; i < 14; i++) {
      const m = track(new THREE.MeshStandardMaterial({ color: i % 2 ? c1 : c2.clone().lerp(new THREE.Color("#fff"), 0.4), metalness: 0.6, roughness: 0.25 }));
      const mesh = new THREE.Mesh(geos[i % geos.length], m);
      mesh.position.set((Math.random() - 0.5) * 7, (Math.random() - 0.5) * 12, -Math.random() * 8);
      mesh.userData.seed = Math.random() * 10;
      shapes.push(mesh);
      scene.add(mesh);
    }
    scene.add(new THREE.AmbientLight(0xffffff, 0.8));
    const dl = new THREE.DirectionalLight(0xffffff, 2.5);
    dl.position.set(3, 5, 5);
    scene.add(dl);
    const base = shapes.map((s) => s.position.clone());
    update = (lt) => {
      shapes.forEach((s, i) => {
        const sd = s.userData.seed as number;
        s.rotation.set(lt * 0.5 + sd, lt * 0.7 + sd, 0);
        s.position.y = base[i].y + Math.sin(lt * 0.8 + sd) * 0.5;
      });
    };
  }

  return {
    key,
    scene,
    camera,
    update,
    dispose: () => disposables.forEach((d) => d.dispose()),
  };
}

function sceneKey(clip: Clip, pool: MediaPool, W: number, H: number) {
  const imgsReady = (clip.threeMediaIds || []).map((id) => (pool.image(id) ? 1 : 0)).join("");
  return JSON.stringify([clip.three, clip.text, clip.textStyle, clip.threeColor, clip.threeColor2, clip.threeMediaIds, clip.transform, imgsReady, W, H]);
}

/** Render a 3D clip and return the WebGL canvas (valid until the next call). */
export function renderThree(clip: Clip, lt: number, W: number, H: number, outW: number, outH: number, pool: MediaPool): HTMLCanvasElement | null {
  try {
    const r = getRenderer(outW, outH);
    const key = sceneKey(clip, pool, W, H);
    let b = cache.get(clip.id);
    if (!b || b.key !== key) {
      b?.dispose();
      b = build(clip, W, H, pool, key);
      cache.set(clip.id, b);
      if (cache.size > 16) {
        const first = cache.keys().next().value as string;
        if (first !== clip.id) {
          cache.get(first)?.dispose();
          cache.delete(first);
        }
      }
    }
    b.update(lt, clip.duration);
    r.setClearColor(0x000000, 0);
    r.clear();
    r.render(b.scene, b.camera);
    return r.domElement;
  } catch (e) {
    console.error("3D render failed", e);
    return null;
  }
}
