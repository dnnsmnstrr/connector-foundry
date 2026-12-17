// The photo studio gallery-renders.mjs drives: browser code, loaded into
// a headless Chromium page. One part in, one picture out.
//
// The look is a printed part photographed on a table: one plastic for
// every part, a large soft key light from the upper left, a bright room
// around it, and the shadows a real room gives (dark in the corners and
// the holes, soft where the part meets the table). A rasteriser has none
// of that in one frame, so a picture is the average of FRAMES frames,
// each lit by one small light with a hard shadow: two fifths of them
// scattered over the key light's disc, the rest over the whole sky. The
// average of many hard shadows is the soft one, and a corner that few of
// the sky's lights reach comes out as dark as it would be. Each frame is
// also drawn a fraction of a pixel aside, which is the antialiasing.
//
// The table is not in the picture: only its shadow is, as black with an
// alpha, so the PNG sits on a white README and a dark page alike.
import * as THREE from "three";
import { toCreasedNormals } from "three/addons/utils/BufferGeometryUtils.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { indexStl } from "/src/site/heroMeshes.js";

// The app's own model colour (StlViewer.jsx's MODEL_COLOR): the picture
// of a part is the part as the app will show it.
const PLASTIC = 0x5b8ff9;
// OpenSCAD's meshes carry no normals. Facets that meet at less than this
// shade as one curve: a 16-sided post (22.5 degrees) comes out round,
// and a coarse thread's flanks (about 30) keep their edges, which at the
// hero's 32 degrees melt into each other.
const CREASE_ANGLE = THREE.MathUtils.degToRad(25);

const FRAMES = 192;
const KEY_SHARE = 0.4;
// What the key light and the sky each add to a face turned straight at
// them, as a multiple of the plastic's own colour.
const KEY_LEVEL = 0.62;
const SKY_LEVEL = 0.34;
const ROOM_LEVEL = 0.18;
// The key light's place, from the camera: to its left and well above.
const KEY_AZIMUTH = -58;
const KEY_ELEVATION = 50;
// Its size, as the angle its radius covers: what makes a shadow's edge soft.
const KEY_RADIUS = THREE.MathUtils.degToRad(9);
// How dark the table gets where no light reaches it.
const SHADOW_STRENGTH = 0.62;
// The sky's lights dim the table a little a long way from the part: a
// haze that would stop at the frame's edge. Below this much it is dropped.
const SHADOW_FLOOR = 0.06;
const FOV = 24;
// The part's share of the frame's width and height.
const FILL = 0.86;
const SHADOW_MAP = 2048;

const UP = new THREE.Vector3(0, 1, 0);
// OpenSCAD's Z is up; three.js's Y is.
const Z_UP_TO_Y_UP = new THREE.Matrix4().makeRotationX(-Math.PI / 2);

const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: false });
renderer.setClearColor(0x000000, 0);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.shadowMap.autoUpdate = false;
// Adding float frames up needs blending into a float target.
const FLOAT_BLEND = Boolean(renderer.getContext().getExtension("EXT_float_blend"));

const scene = new THREE.Scene();
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = ROOM_LEVEL;

const plastic = new THREE.MeshPhysicalMaterial({
  color: PLASTIC,
  roughness: 0.52,
  metalness: 0,
  clearcoat: 0.3,
  clearcoatRoughness: 0.45,
});
const table = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShadowMaterial({ opacity: 1 }));
table.rotation.x = -Math.PI / 2;
table.receiveShadow = true;
const light = new THREE.DirectionalLight(0xffffff, 1);
light.castShadow = true;
light.shadow.mapSize.set(SHADOW_MAP, SHADOW_MAP);
scene.add(table, light, light.target);

// Adds a frame to a sum: source and destination both taken whole.
const adder = new THREE.ShaderMaterial({
  uniforms: { map: { value: null } },
  vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
  fragmentShader: `uniform sampler2D map; varying vec2 vUv; void main() { gl_FragColor = texture2D(map, vUv); }`,
  blending: THREE.CustomBlending,
  blendEquation: THREE.AddEquation,
  blendSrc: THREE.OneFactor,
  blendDst: THREE.OneFactor,
  blendSrcAlpha: THREE.OneFactor,
  blendDstAlpha: THREE.OneFactor,
  depthTest: false,
  depthWrite: false,
});
const adderScene = new THREE.Scene();
adderScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), adder));
const adderCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

// For choosing a view: a face's direction as a colour and its distance as
// the alpha, so two neighbouring pixels that differ are an edge.
const sketch = new THREE.ShaderMaterial({
  uniforms: { near: { value: 0 }, far: { value: 1 } },
  vertexShader: `
    varying vec3 vNormal; varying float vDepth;
    void main() {
      vec4 eye = modelViewMatrix * vec4(position, 1.0);
      vNormal = normalize(normalMatrix * normal);
      vDepth = -eye.z;
      gl_Position = projectionMatrix * eye;
    }`,
  fragmentShader: `
    uniform float near; uniform float far;
    varying vec3 vNormal; varying float vDepth;
    void main() {
      gl_FragColor = vec4(normalize(vNormal) * 0.5 + 0.5, 0.02 + 0.98 * clamp((vDepth - near) / (far - near), 0.0, 1.0));
    }`,
  blending: THREE.NoBlending,
});

const radians = THREE.MathUtils.degToRad;

/** The low-discrepancy sequence of `base`: n points that cover 0..1 evenly. */
function halton(index, base) {
  let result = 0;
  let fraction = 1 / base;
  for (let i = index + 1; i > 0; i = Math.floor(i / base)) {
    result += fraction * (i % base);
    fraction /= base;
  }
  return result;
}

/** The unit vector `azimuth` degrees round from the front and `elevation` up. */
function direction(azimuth, elevation) {
  const az = radians(azimuth);
  const el = radians(elevation);
  return new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
}

/**
 * The frames' lights: where each one is and how bright, and how much of
 * the table's light it is (`share`, which sums to 1).
 */
function frameLights(azimuth) {
  const keyCount = Math.round(FRAMES * KEY_SHARE);
  const skyCount = FRAMES - keyCount;
  const key = direction(azimuth + KEY_AZIMUTH, KEY_ELEVATION);
  const side = new THREE.Vector3().crossVectors(UP, key).normalize();
  const over = new THREE.Vector3().crossVectors(key, side);
  const lights = [];
  for (let i = 0; i < keyCount; i++) {
    const r = Math.sqrt(halton(i, 2)) * Math.tan(KEY_RADIUS);
    const phi = 2 * Math.PI * halton(i, 3);
    const dir = key
      .clone()
      .addScaledVector(side, r * Math.cos(phi))
      .addScaledVector(over, r * Math.sin(phi))
      .normalize();
    // three.js divides a light by pi on its way to a matt surface.
    lights.push({ dir, intensity: (KEY_LEVEL * Math.PI * FRAMES) / keyCount });
  }
  for (let i = 0; i < skyCount; i++) {
    // Even over the sky's solid angle: a face looking straight up gets
    // half of what each light would give it head-on.
    const y = 0.04 + 0.96 * halton(i, 2);
    const phi = 2 * Math.PI * halton(i, 3);
    const flat = Math.sqrt(1 - y * y);
    const dir = new THREE.Vector3(flat * Math.cos(phi), y, flat * Math.sin(phi));
    lights.push({ dir, intensity: (SKY_LEVEL * 2 * Math.PI * FRAMES) / skyCount });
  }
  const total = lights.reduce((sum, l) => sum + l.intensity * l.dir.y, 0);
  for (const l of lights) l.share = (l.intensity * l.dir.y) / total;
  return lights;
}

/**
 * The part as a mesh standing on the table at the origin, turned as the
 * view asks.
 * @param {Uint8Array} stl
 * @param {{ rotate?: number[] }} view
 */
function stand(stl, view) {
  const { positions, indices } = indexStl(stl);
  const indexed = new THREE.BufferGeometry();
  indexed.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  indexed.setIndex(new THREE.BufferAttribute(indices, 1));
  const [rx, ry, rz] = (view.rotate ?? [0, 0, 0]).map(radians);
  indexed.applyMatrix4(
    Z_UP_TO_Y_UP.clone().multiply(
      new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz, "ZYX")),
    ),
  );
  indexed.computeBoundingBox();
  const box = /** @type {THREE.Box3} */ (indexed.boundingBox);
  const centre = box.getCenter(new THREE.Vector3());
  indexed.translate(-centre.x, -box.min.y, -centre.z);
  indexed.computeBoundingBox();
  indexed.computeBoundingSphere();
  // How much of its footprint the part rests on: the area of the
  // triangles lying on the table, over the footprint's rectangle.
  const size = box.getSize(new THREE.Vector3());
  const onTable = size.y * 0.004;
  let resting = 0;
  const [a, b, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  for (let i = 0; i < indices.length; i += 3) {
    a.fromArray(positions, indices[i] * 3);
    b.fromArray(positions, indices[i + 1] * 3);
    c.fromArray(positions, indices[i + 2] * 3);
    if (a.y > onTable || b.y > onTable || c.y > onTable) continue;
    resting += Math.abs((b.x - a.x) * (c.z - a.z) - (c.x - a.x) * (b.z - a.z)) / 2;
  }
  const mesh = new THREE.Mesh(toCreasedNormals(indexed, CREASE_ANGLE), plastic);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return {
    mesh,
    footing: resting / (size.x * size.z),
    points: /** @type {Float32Array} */ (indexed.getAttribute("position").array),
    box: /** @type {THREE.Box3} */ (indexed.boundingBox),
    sphere: /** @type {THREE.Sphere} */ (indexed.boundingSphere),
  };
}

/**
 * A camera looking from `azimuth` and `elevation`, as close as shows every
 * point with the part filling FILL of the frame, and the part centred.
 */
function frame(part, azimuth, elevation, width, height) {
  const camera = new THREE.PerspectiveCamera(FOV, width / height, 1, 10);
  const back = direction(azimuth, elevation);
  const right = new THREE.Vector3().crossVectors(UP, back).normalize();
  const up = new THREE.Vector3().crossVectors(back, right);
  const ty = Math.tan(radians(FOV) / 2) * FILL;
  const tx = ty * camera.aspect;
  // For each side of the frame, the point that pushes the camera back
  // furthest: |x - cx| <= (cz - z) * tx, and the same for y.
  let [a, b, c, d] = [-Infinity, -Infinity, -Infinity, -Infinity];
  const p = new THREE.Vector3();
  const { points } = part;
  const stride = Math.max(1, Math.floor(points.length / 3 / 60000)) * 3;
  for (let i = 0; i < points.length; i += stride) {
    p.fromArray(points, i);
    const [x, y, z] = [p.dot(right), p.dot(up), p.dot(back)];
    a = Math.max(a, x + z * tx);
    b = Math.max(b, -x + z * tx);
    c = Math.max(c, y + z * ty);
    d = Math.max(d, -y + z * ty);
  }
  const distance = Math.max((a + b) / (2 * tx), (c + d) / (2 * ty));
  camera.position
    .copy(back)
    .multiplyScalar(distance)
    .addScaledVector(right, (a - b) / 2)
    .addScaledVector(up, (c - d) / 2);
  camera.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(right, up, back));
  const reach = part.sphere.radius * 2.2 + part.sphere.center.length();
  camera.near = Math.max(distance - reach, distance / 100);
  camera.far = distance + reach * 30;
  camera.updateProjectionMatrix();
  return camera;
}

function aim(part, dir) {
  const { center, radius } = part.sphere;
  light.target.position.copy(center);
  light.position.copy(center).addScaledVector(dir, radius * 4);
  const shadow = light.shadow;
  const half = radius * 1.04;
  Object.assign(shadow.camera, { left: -half, right: half, top: half, bottom: -half });
  shadow.camera.near = radius * 2;
  // Far enough behind the part for the lowest sky light's shadow on the table.
  shadow.camera.far = radius * 40;
  shadow.camera.updateProjectionMatrix();
  // A shadow map's pixel is this wide on the part: a face must not
  // shadow itself for being a pixel's depth off.
  const texel = (2 * half) / SHADOW_MAP;
  shadow.bias = -0.00002;
  shadow.normalBias = texel * 1.6;
}

function target(width, height, type, depthBuffer = false) {
  return new THREE.WebGLRenderTarget(width, height, {
    type,
    format: THREE.RGBAFormat,
    minFilter: THREE.NearestFilter,
    magFilter: THREE.NearestFilter,
    depthBuffer,
  });
}

function addTo(sum, source) {
  adder.uniforms.map.value = source.texture;
  renderer.setRenderTarget(sum);
  renderer.autoClear = false;
  renderer.render(adderScene, adderCamera);
  renderer.autoClear = true;
}

function clear(sum) {
  renderer.setRenderTarget(sum);
  renderer.clear();
}

// Bright values roll off instead of clipping: a highlight keeps its shape.
const KNEE = 0.82;
const shoulder = (x) => (x <= KNEE ? x : KNEE + (1 - KNEE) * Math.tanh((x - KNEE) / (1 - KNEE)));
const encode = (x) => (x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055);
const smooth = (t) => {
  const x = Math.min(1, Math.max(0, t));
  return x * x * (3 - 2 * x);
};

/**
 * @param {string} stlBase64 the part, as a binary STL
 * @param {{ rotate?: number[], azimuth: number, elevation: number }} view
 * @param {{ width: number, height: number }} size
 * @returns {string} the picture's pixels: RGBA, 8 bits each, rows from the top, as base64
 */
function photograph(stlBase64, view, { width, height }) {
  const part = stand(
    Uint8Array.from(atob(stlBase64), (ch) => ch.charCodeAt(0)),
    view,
  );
  scene.add(part.mesh);
  const tableSize = part.sphere.radius * 80;
  table.scale.set(tableSize, tableSize, 1);
  renderer.setSize(width, height, false);
  const camera = frame(part, view.azimuth, view.elevation, width, height);
  const sumType = FLOAT_BLEND ? THREE.FloatType : THREE.HalfFloatType;
  const shot = target(width, height, THREE.HalfFloatType, true);
  const partSum = target(width, height, sumType);
  const tableSum = target(width, height, sumType);
  clear(partSum);
  clear(tableSum);

  frameLights(view.azimuth).forEach((l, i) => {
    camera.setViewOffset(width, height, halton(i, 5) - 0.5, halton(i, 7) - 0.5, width, height);
    aim(part, l.dir);
    light.intensity = l.intensity;
    renderer.shadowMap.needsUpdate = true;

    table.visible = false;
    plastic.colorWrite = true;
    renderer.setRenderTarget(shot);
    renderer.render(scene, camera);
    addTo(partSum, shot);

    // The table's shadow alone, behind the part: the part still hides it.
    table.visible = true;
    table.material.opacity = l.share;
    plastic.colorWrite = false;
    renderer.setRenderTarget(shot);
    renderer.render(scene, camera);
    addTo(tableSum, shot);
  });
  plastic.colorWrite = true;

  const partPixels = new Float32Array(width * height * 4);
  const tablePixels = new Float32Array(width * height * 4);
  renderer.readRenderTargetPixels(partSum, 0, 0, width, height, partPixels);
  renderer.readRenderTargetPixels(tableSum, 0, 0, width, height, tablePixels);
  renderer.setRenderTarget(null);
  for (const t of [shot, partSum, tableSum]) t.dispose();
  scene.remove(part.mesh);
  part.mesh.geometry.dispose();

  const image = new Uint8ClampedArray(width * height * 4);
  // A shadow that reaches the frame's edge fades out before it.
  const margin = 0.07;
  for (let y = 0; y < height; y++) {
    const fadeY = smooth(Math.min(y, height - 1 - y) / (height * margin));
    for (let x = 0; x < width; x++) {
      // WebGL's rows run bottom to top.
      const from = ((height - 1 - y) * width + x) * 4;
      const to = (y * width + x) * 4;
      const cover = Math.min(1, partPixels[from + 3] / FRAMES);
      const fade = fadeY * smooth(Math.min(x, width - 1 - x) / (width * margin));
      const dimmed = Math.max(0, tablePixels[from + 3] - SHADOW_FLOOR) / (1 - SHADOW_FLOOR);
      const shade = Math.min(1 - cover, dimmed * SHADOW_STRENGTH * fade);
      const alpha = cover + shade;
      for (let ch = 0; ch < 3; ch++) {
        // The sums are premultiplied: the part's colour times its cover.
        const colour = cover > 0 ? shoulder(partPixels[from + ch] / FRAMES / cover) : 0;
        image[to + ch] = alpha > 0 ? Math.round((255 * encode(colour) * cover) / alpha) : 0;
      }
      image[to + 3] = Math.round(255 * alpha);
    }
  }
  // Not through a canvas: it stores colours multiplied by their alpha,
  // and a faint shadow's would not come back the same.
  let binary = "";
  for (let i = 0; i < image.length; i += 0x8000)
    binary += String.fromCharCode(...image.subarray(i, i + 0x8000));
  return btoa(binary);
}

/**
 * How much of the part's shape each view shows (`edges`: the count of
 * pixels where the surface turns or steps) and how well the part stands
 * that way up (`footing`, see stand()), for each of `views` in turn.
 * @param {string} stlBase64
 * @param {{ rotate?: number[], azimuth: number, elevation: number }[]} views
 * @returns {{ edges: number, footing: number }[]}
 */
function detail(stlBase64, views) {
  const stl = Uint8Array.from(atob(stlBase64), (ch) => ch.charCodeAt(0));
  const [width, height] = [320, 240];
  const shot = target(width, height, THREE.UnsignedByteType, true);
  const pixels = new Uint8Array(width * height * 4);
  const stands = new Map();
  const scores = views.map((view) => {
    const key = JSON.stringify(view.rotate ?? [0, 0, 0]);
    if (!stands.has(key)) stands.set(key, stand(stl, view));
    const part = stands.get(key);
    const camera = frame(part, view.azimuth, view.elevation, width, height);
    const distance = camera.position.distanceTo(part.sphere.center);
    sketch.uniforms.near.value = distance - part.sphere.radius;
    sketch.uniforms.far.value = distance + part.sphere.radius;
    part.mesh.material = sketch;
    const stage = new THREE.Scene();
    stage.add(part.mesh);
    renderer.setRenderTarget(shot);
    renderer.render(stage, camera);
    renderer.readRenderTargetPixels(shot, 0, 0, width, height, pixels);
    let edges = 0;
    for (let y = 0; y < height - 1; y++) {
      for (let x = 0; x < width - 1; x++) {
        const at = (y * width + x) * 4;
        if (pixels[at + 3] === 0) continue;
        for (const next of [at + 4, at + width * 4]) {
          if (pixels[next + 3] === 0) continue;
          const turn =
            Math.abs(pixels[at] - pixels[next]) +
            Math.abs(pixels[at + 1] - pixels[next + 1]) +
            Math.abs(pixels[at + 2] - pixels[next + 2]);
          if (turn > 40 || Math.abs(pixels[at + 3] - pixels[next + 3]) > 8) {
            edges++;
            break;
          }
        }
      }
    }
    return { edges, footing: part.footing };
  });
  renderer.setRenderTarget(null);
  shot.dispose();
  for (const part of stands.values()) part.mesh.geometry.dispose();
  return scores;
}

Object.assign(window, { studio: { photograph, detail } });
