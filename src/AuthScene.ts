import {
  AdditiveBlending,
  ACESFilmicToneMapping,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Color,
  Group,
  HalfFloatType,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  PMREMGenerator,
  PointLight,
  Points,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  Vector2,
  Vector3,
  Vector4,
  WebGLRenderer,
  WebGLRenderTarget,
} from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";
import { Reflector } from "three/addons/objects/Reflector.js";
import { hoops } from "./Mark";

export type AuthScene = {
  /** How much of the form is complete; each value closes one hoop (0–1). */
  progress(outer: number, inner: number): void;
  /** A key was typed: a drop hits the water and the hoops answer. */
  key(): void;
  focus(field: string): void;
  error(): void;
  /** Align the mark and fly through its core. */
  dive(): Promise<void>;
  dispose(): void;
};

const unit = 0.1; // 32-grid mark units to world units.
const toward = new Vector3(Math.SQRT1_2, -Math.SQRT1_2, 0);
const clamp = (x: number) => Math.min(1, Math.max(0, x));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const out = (x: number) => 1 - (1 - clamp(x)) ** 4;
const inOut = (x: number) => {
  const t = clamp(x);
  return t < 0.5 ? 8 * t ** 4 : 1 - (-2 * t + 2) ** 4 / 2;
};

class Spring {
  v = 0;
  to: number;
  constructor(public x = 0) {
    this.to = x;
  }
  step(dt: number, stiffness: number, damping: number) {
    this.v += ((this.to - this.x) * stiffness - this.v * damping) * dt;
    this.x += this.v * dt;
    return this.x;
  }
}

/** A ring whose thickness follows the flat mark exactly when seen head-on. */
function hoop(
  [R, O]: readonly [number, number],
  [r, o]: readonly [number, number],
) {
  const around = 220,
    tube = 40;
  const position: number[] = [],
    index: number[] = [];
  for (let i = 0; i < around; i++) {
    const a = (i / around) * Math.PI * 2;
    const cos = Math.cos(a),
      sin = Math.sin(a);
    const x1 = toward.x * O + cos * R,
      y1 = toward.y * O + sin * R;
    const x2 = toward.x * o + cos * r,
      y2 = toward.y * o + sin * r;
    const half = Math.hypot(x1 - x2, y1 - y2) / 2;
    for (let j = 0; j < tube; j++) {
      const b = (j / tube) * Math.PI * 2;
      const across = (1 + Math.cos(b)) / 2;
      position.push(
        lerp(x2, x1, across) * unit,
        lerp(y2, y1, across) * unit,
        Math.sin(b) * (0.28 + half * 0.5) * unit,
      );
      const ni = (i + 1) % around,
        nj = (j + 1) % tube;
      const p = i * tube + j,
        q = ni * tube + j,
        s = ni * tube + nj,
        t = i * tube + nj;
      index.push(p, q, s, p, s, t);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute(
    "position",
    new BufferAttribute(new Float32Array(position), 3),
  );
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

const water = {
  name: "Water",
  uniforms: {
    color: { value: new Color() },
    tDiffuse: { value: null },
    textureMatrix: { value: null },
    time: { value: 0 },
    drops: { value: Array.from({ length: 8 }, () => new Vector4(0, 0, -99)) },
    glow: { value: new Color() },
  },
  vertexShader: `
    uniform mat4 textureMatrix;
    varying vec4 vUv;
    varying vec2 vAt;
    void main() {
      vUv = textureMatrix * vec4(position, 1.);
      vAt = (modelMatrix * vec4(position, 1.)).xz;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
    }`,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform float time;
    uniform vec4 drops[8];
    uniform vec3 glow;
    varying vec4 vUv;
    varying vec2 vAt;
    void main() {
      vec2 slope = vec2(
        sin(vAt.x * 2.1 + time * .7) + sin(vAt.y * 3.7 - time * .9 + vAt.x),
        sin(vAt.y * 2.9 + time * .6) + sin(vAt.x * 4.3 + time * .8 - vAt.y)
      ) * .045;
      float crest = 0.;
      for (int i = 0; i < 8; i++) {
        vec2 off = vAt - drops[i].xy;
        float age = time - drops[i].z;
        float d = length(off);
        float x = d - age * 1.9;
        float wave = drops[i].w * exp(-x * x * 5.) * exp(-age * .95) * sin(x * 11.);
        slope += off / (d + .001) * wave;
        crest += max(wave, 0.) / (1. + d);
      }
      vec2 uv = vUv.xy / vUv.w + slope * vec2(.035, .06);
      vec3 col = vec3(0.);
      float grain = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
      float sum = 0.;
      for (int i = -5; i <= 5; i++) {
        float f = float(i) + grain - .5;
        float w = exp(-f * f * .07);
        col += min(texture2D(tDiffuse, uv + vec2(f * .0007, f * .0026)).rgb, vec3(3.)) * w;
        sum += w;
      }
      col /= sum;
      float far = exp(-dot(vAt, vAt) * .03);
      // Dissolves into the dark instead of ending in a horizon line.
      float shore = 1. - smoothstep(2.5, 8.5, length(vAt));
      gl_FragColor = vec4(col * .66 * far + glow * crest * far, shore);
    }`,
};

const film = {
  uniforms: {
    tDiffuse: { value: null },
    time: { value: 0 },
    flash: { value: 0 },
    split: { value: 0 },
    alarm: { value: 0 },
    fade: { value: 0 },
    aspect: { value: 1 },
    centre: { value: new Vector2(0.5, 0.5) },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform float time, flash, split, alarm, fade, aspect;
    uniform vec2 centre;
    varying vec2 vUv;
    float hash(vec2 p) {
      vec3 q = fract(vec3(p.xyx) * .1031);
      q += dot(q, q.yzx + 33.33);
      return fract((q.x + q.y) * q.z);
    }
    void main() {
      vec2 d = vUv - centre;
      float r2 = dot(d, d);
      vec2 shift = d * (.0035 + split * .05) * (r2 * 2. + split);
      vec3 col = vec3(
        texture2D(tDiffuse, vUv - shift).r,
        texture2D(tDiffuse, vUv).g,
        texture2D(tDiffuse, vUv + shift).b
      );
      // Anamorphic streak: only the brightest light spreads sideways.
      vec3 streak = vec3(0.);
      for (int i = -16; i <= 16; i++) {
        float f = float(i) + hash(gl_FragCoord.xy + time * 61.) - .5;
        vec3 s = texture2D(tDiffuse, vUv + vec2(f * .019, 0.)).rgb;
        streak += s * smoothstep(.82, 1., dot(s, vec3(.333))) * exp(-abs(f) * .2);
      }
      col += streak * vec3(.32, .4, 1.) * (.035 + flash * .34);
      float line = exp(-abs(d.y) * 240.) * exp(-abs(d.x) * 2.6);
      col += line * flash * vec3(.5, .58, 1.) * .8;
      vec2 v = (vUv - .5) * vec2(min(aspect, 1.6) / 1.6, 1.);
      col *= 1. - smoothstep(.3, .95, length(v)) * .62;
      float l = dot(col, vec3(.3, .59, .11));
      col = mix(col, l * vec3(1.35, .33, .36), alarm);
      col += (hash(gl_FragCoord.xy + floor(time * 24.) * 17.3) - .5) * (.042 + .03 * (1. - l));
      gl_FragColor = vec4(mix(col, vec3(.0353, .0353, .0392), fade), 1.);
    }`,
};

function studio(renderer: WebGLRenderer) {
  // Softboxes in a black room; the hoops only ever show these reflections.
  const room = new Scene();
  room.background = new Color(0.085, 0.087, 0.1);
  const box = new BoxGeometry();
  const light = (
    color: number,
    power: number,
    at: [number, number, number],
    size: [number, number, number],
  ) => {
    const mesh = new Mesh(
      box,
      new MeshBasicMaterial({ color: new Color(color).multiplyScalar(power) }),
    );
    mesh.position.set(...at);
    mesh.scale.set(...size);
    mesh.lookAt(0, 0, 0);
    room.add(mesh);
  };
  light(0xffffff, 12, [0, 8, 1], [11, 0.9, 0.1]);
  light(0xe8ecff, 8, [-8, 1.5, 3], [0.7, 9, 0.1]);
  light(0x5e6ad2, 15, [7, -1, -5], [2.4, 8, 0.1]);
  light(0xffd8b4, 7, [8, 3, 4], [0.45, 6, 0.1]);
  light(0xffffff, 1.1, [1, 1.5, 9], [5, 1.3, 0.1]);
  light(0x8790c8, 0.35, [0, -9, 0], [16, 16, 0.1]);
  const pmrem = new PMREMGenerator(renderer);
  const target = pmrem.fromScene(room, 0.012);
  pmrem.dispose();
  box.dispose();
  room.traverse(
    (o) => o instanceof Mesh && (o.material as MeshBasicMaterial).dispose(),
  );
  return target;
}

export function createScene(
  canvas: HTMLCanvasElement,
  started: () => void,
): AuthScene {
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  // Throws without a real GPU; the caller then keeps the flat version.
  const renderer = new WebGLRenderer({
    canvas,
    powerPreference: "high-performance",
    failIfMajorPerformanceCaveat: true,
  });
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  const scene = new Scene();
  scene.background = new Color(0x050506);
  const environment = studio(renderer);
  scene.environment = environment.texture;

  const metal = new MeshPhysicalMaterial({
    color: 0xd4d5dc,
    metalness: 1,
    roughness: 0.17,
    iridescence: 0.35,
    iridescenceIOR: 1.6,
    iridescenceThicknessMinimum: 180,
    iridescenceThicknessMaximum: 420,
  });
  // A pearl lit from inside: brighter where it faces the lens.
  const ember = new ShaderMaterial({
    uniforms: { heat: { value: 0 }, time: { value: 0 } },
    vertexShader: `
      varying vec3 vNormal, vEye, vAt;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.);
        vNormal = normalMatrix * normal;
        vEye = -mv.xyz;
        vAt = normal;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      uniform float heat, time;
      varying vec3 vNormal, vEye, vAt;
      void main() {
        vec3 n = normalize(vNormal);
        float face = max(dot(n, normalize(vEye)), 0.);
        float key = max(dot(n, normalize(vec3(-.45, .75, .5))), 0.);
        float veil = sin(vAt.y * 5. + sin(vAt.x * 4. + time * .5) * 1.4 - time * .6) * .5 + .5;
        vec3 col = mix(vec3(.05, .06, .16), vec3(.62, .66, .95), pow(face, 2.2));
        col *= (.34 + .3 * veil) * heat;
        col += vec3(.85, .88, 1.) * pow(key, 3.) * .55 * min(heat, 1.4);
        col += vec3(.5, .56, 1.) * pow(1. - face, 3.5) * .9;
        gl_FragColor = vec4(col, 1.);
      }`,
  });
  const mark = new Group();
  const outer = new Mesh(hoop(hoops[0], hoops[1]), metal);
  const inner = new Mesh(hoop(hoops[2], hoops[3]), metal);
  const core = new Mesh(new SphereGeometry(hoops[4][0] * unit, 64, 48), ember);
  const coreAt = toward.clone().multiplyScalar(hoops[4][1] * unit);
  core.position.copy(coreAt);
  const lamp = new PointLight(0xb9c2ff, 0, 9, 1.6);
  lamp.position.copy(coreAt);
  mark.add(outer, inner, core, lamp);
  scene.add(mark);

  const haze = new Mesh(
    new PlaneGeometry(34, 20),
    new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      uniforms: { time: { value: 0 }, power: { value: 0 } },
      vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
      fragmentShader: `
        uniform float time, power;
        varying vec2 vUv;
        void main() {
          vec2 p = (vUv - .5) * vec2(3.4, 2.);
          p += .12 * vec2(sin(p.y * 3. + time * .17), sin(p.x * 2.3 - time * .13));
          float g = exp(-dot(p, p) * 3.4);
          float beam = exp(-pow((p.x + p.y * .55) * 2.4, 2.)) * smoothstep(-.9, 1.1, p.y);
          gl_FragColor = vec4(vec3(.0135, .0145, .023) * g + vec3(.011, .0115, .0155) * beam, power);
        }`,
    }),
  );
  haze.position.z = -7;
  scene.add(haze);

  const count = 1100;
  const dust = new BufferGeometry();
  const spots = new Float32Array(count * 3),
    seeds = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    spots[i * 3] = (Math.random() - 0.5) * 17;
    spots[i * 3 + 1] = Math.random() * 6 - 1.7;
    spots[i * 3 + 2] = Math.random() * 14 - 6.5;
    seeds[i] = Math.random();
  }
  dust.setAttribute("position", new BufferAttribute(spots, 3));
  dust.setAttribute("seed", new BufferAttribute(seeds, 1));
  const dustMaterial = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    uniforms: {
      time: { value: 0 },
      pixel: { value: 1 },
      sharp: { value: 8 },
      power: { value: 0 },
      rush: { value: 0 },
    },
    vertexShader: `
      attribute float seed;
      uniform float time, pixel, sharp, rush;
      varying float vAlpha;
      varying float vTint;
      void main() {
        vec3 p = position;
        float a = time * (.02 + seed * .03);
        p.xz = mat2(cos(a), -sin(a), sin(a), cos(a)) * p.xz;
        p.y += sin(time * .3 + seed * 40.) * .2;
        p.z += rush * (2. + seed * 5.);
        vec4 mv = modelViewMatrix * vec4(p, 1.);
        float away = max(-mv.z, .05);
        // Out-of-focus specks grow and fade like lens bokeh.
        float blur = abs(away - sharp) / sharp;
        float size = (1.1 + seed * 1.5 + blur * blur * 26.) * pixel * 5. / away;
        gl_PointSize = min(size, 90. * pixel);
        vAlpha = (.28 + .72 * seed) / (1. + blur * blur * 34.) * smoothstep(.2, 1.4, away);
        vAlpha *= .6 + .4 * sin(time * (.6 + seed) + seed * 60.);
        vTint = seed;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      uniform float power;
      varying float vAlpha;
      varying float vTint;
      void main() {
        float d = length(gl_PointCoord - .5);
        float disc = smoothstep(.5, .36, d);
        gl_FragColor = vec4(mix(vec3(.65, .7, 1.), vec3(1., .9, .8), step(.82, vTint)), disc * vAlpha * power);
      }`,
  });
  const specks = new Points(dust, dustMaterial);
  specks.frustumCulled = false;
  scene.add(specks);

  const pool = new Reflector(new PlaneGeometry(40, 40), {
    shader: water,
    textureWidth: 1024,
    textureHeight: 1024,
    multisample: 0,
  });
  (pool.material as ShaderMaterial).transparent = true;
  pool.rotation.x = -Math.PI / 2;
  pool.position.y = -1.62;
  scene.add(pool);
  const poolUniforms = (pool.material as ShaderMaterial).uniforms;

  const camera = new PerspectiveCamera(32, 1, 0.05, 60);
  const composer = new EffectComposer(
    renderer,
    new WebGLRenderTarget(1, 1, { type: HalfFloatType, samples: 4 }),
  );
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new Vector2(1, 1), 0.34, 0.8, 1);
  composer.addPass(bloom);
  const output = new OutputPass();
  composer.addPass(output);
  const print = new ShaderPass(film);
  composer.addPass(print);

  let width = 1,
    height = 1,
    quality = 1,
    sharpness = 1,
    distance = 8.4,
    shiftX = 0,
    shiftY = 0;
  function resize() {
    width = canvas.clientWidth || innerWidth;
    height = canvas.clientHeight || innerHeight;
    // Large displays get the same number of pixels, not more of them.
    sharpness =
      quality *
      Math.min(devicePixelRatio, 1.75, Math.sqrt(3.2e6 / (width * height)));
    renderer.setPixelRatio(sharpness);
    renderer.setSize(width, height, false);
    composer.setPixelRatio(sharpness);
    composer.setSize(width, height);
    const wide = width >= 900;
    const aspect = width / height;
    camera.aspect = aspect;
    // The form sits on the left; on narrow screens it sits under the mark.
    shiftX = wide ? 0.2 : 0;
    shiftY = wide ? 0 : 0.29;
    distance = wide
      ? Math.max(9.1, 14.2 / aspect)
      : Math.max(14.5, 8.2 / aspect);
    dustMaterial.uniforms.pixel.value = sharpness * (height / 900);
    print.uniforms.aspect.value = aspect;
    if (still) draw(0);
  }

  // Motion state. Nothing here goes through React.
  const s = {
    a: new Spring(),
    b: new Spring(),
    yaw: new Spring(),
    pitch: new Spring(),
    camX: new Spring(),
    camY: new Spring(),
    near: new Spring(),
    glow: new Spring(),
    punch: new Spring(),
  };
  let time = 0,
    start = 0,
    last = 0,
    frame = 0,
    landed = 0,
    closedA = 0,
    closedB = 0,
    flash = 0,
    alarm = 0,
    dropAt = 0,
    flick = 1,
    diving = 0,
    arrived: (() => void) | undefined,
    slow = 0,
    measured = 0;
  const pointer = new Vector2();
  const aim = new Vector3(),
    eye = new Vector3(),
    target = new Vector3();
  function drop(x: number, z: number, power: number) {
    poolUniforms.drops.value[dropAt++ % 8].set(x, z, time, power);
  }

  function draw(dt: number) {
    const age = still ? 99 : time - start;
    // Opening shot: the hoops fly past the lens and land around the core.
    const landB = inOut((age - 0.25) / 1.45),
      landA = inOut((age - 0.55) / 1.65);
    inner.position.z = (1 - landB) * 11;
    outer.position.z = (1 - landA) * 13;
    if (!still && landed === 0 && age > 1.42) {
      landed = 1;
      flash = Math.max(flash, 0.45);
      drop(0.5, 0.2, 0.6);
      s.punch.v += 1.1;
    }
    if (!still && landed === 1 && age > 1.86) {
      landed = 2;
      flash = 1;
      drop(0.2, 0, 1.5);
      s.punch.v += 2.6;
      s.yaw.v -= 0.6;
    }
    const settled = still ? 0 : clamp((age - 3.3) / 2.2);
    const drift = settled * settled * (3 - 2 * settled);
    const spinA = (1 - landA) * 2.6,
      spinB = (1 - landB) * -3.4;
    s.a.to = Math.sin(time * 0.43) * 0.85 * drift * (1 - closedA);
    s.b.to = Math.sin(time * 0.57 + 1.3) * 1.25 * drift * (1 - closedB);
    s.yaw.to = -0.3 * (1 - (closedA + closedB) * 0.3) + pointer.x * 0.34;
    s.pitch.to = pointer.y * 0.2 + Math.sin(time * 0.5) * 0.03;
    s.camX.to = pointer.x * 0.5;
    s.camY.to = pointer.y * 0.22;
    s.glow.to = 0.75 + closedA * 0.3 + closedB * 0.55;
    const steps = still ? 0 : Math.max(1, Math.ceil(dt / 0.008));
    for (let i = 0; i < steps; i++) {
      const h = dt / steps;
      s.a.step(h, 26, 5);
      s.b.step(h, 34, 5);
      s.yaw.step(h, 12, 5);
      s.pitch.step(h, 12, 5);
      s.camX.step(h, 7, 5);
      s.camY.step(h, 7, 5);
      s.near.step(h, 9, 5.5);
      s.glow.step(h, 40, 8);
      s.punch.step(h, 130, 11);
    }
    flash *= Math.exp(-dt * 2.3);
    alarm *= Math.exp(-dt * 2.1);

    const dive = diving ? clamp((time - diving) / 1.5) : 0;
    const go = dive ** 2.5;
    // Both hoops hinge on the line through their shared point, so they
    // always touch there no matter how far they open.
    outer.setRotationFromAxisAngle(toward, s.a.x + spinA + go * 2.2);
    inner.setRotationFromAxisAngle(toward, s.b.x + spinB - go * 3.1);
    mark.rotation.set(
      s.pitch.x * (1 - go),
      (still ? -0.3 : s.yaw.x) * (1 - go),
      0,
    );
    mark.position.y = still ? 0 : Math.sin(time * 0.62) * 0.045 * drift;
    scene.environmentRotation.set(
      0.1,
      (still ? 0.5 : 0.5 + time * 0.11) + (1 - landA) * 2.4,
      0,
    );
    const wake = still ? 1 : out(age / 1.5);
    const heat = (still ? 1 : Math.max(0, s.glow.x)) * wake + go * 16;
    ember.uniforms.heat.value = heat;
    ember.uniforms.time.value = time;
    lamp.intensity = heat * 3.4;
    haze.material.uniforms.power.value = wake;
    haze.material.uniforms.time.value = time;
    dustMaterial.uniforms.power.value = wake * 0.75;
    dustMaterial.uniforms.time.value = time;
    dustMaterial.uniforms.rush.value = go * 2.2;
    poolUniforms.time.value = time;
    poolUniforms.glow.value
      .setRGB(0.1, 0.12, 0.3)
      .multiplyScalar(0.35 + Math.max(0, s.glow.x) * 0.5);

    core.getWorldPosition(target);
    const travel = inOut(age / 3.1);
    const rest = distance + s.punch.x * 0.16 - s.near.x * 0.5;
    eye.set(
      lerp(target.x + 0.1, s.camX.x, travel),
      lerp(target.y + 0.02, 0.35 + s.camY.x, travel),
      lerp(2.5, rest, travel),
    );
    aim.set(
      lerp(target.x, 0, travel),
      lerp(target.y, -0.28, travel),
      lerp(target.z, 0, travel),
    );
    const roll = (1 - travel) * 0.5;
    if (go) {
      eye.lerp(target, go);
      eye.z = lerp(rest, target.z + hoops[4][0] * unit * 0.4, go);
      aim.lerp(target, clamp(dive * 1.6));
      aim.z = target.z - 1;
    }
    camera.position.copy(eye);
    camera.up.set(Math.sin(roll), Math.cos(roll), 0);
    camera.lookAt(aim);
    camera.fov = lerp(lerp(58, 32, travel), 92, go);
    const pan = travel * (1 - inOut(dive * 1.15));
    camera.setViewOffset(
      width,
      height,
      -shiftX * width * pan,
      shiftY * height * pan,
      width,
      height,
    );
    dustMaterial.uniforms.sharp.value = eye.distanceTo(target);
    print.uniforms.time.value = still ? 0 : time % 60;
    print.uniforms.flash.value = flash + go * 0.8;
    print.uniforms.split.value =
      (1 - travel) * 0.22 + flash * 0.12 + alarm * 0.5 + go * 1.6;
    print.uniforms.alarm.value = alarm * 0.75;
    print.uniforms.fade.value = still
      ? 0
      : Math.max(1 - out(age / 0.7), clamp((dive - 0.9) / 0.1));
    print.uniforms.centre.value.set(0.5 + shiftX * pan, 0.5 + shiftY * pan);
    composer.render(dt);
    if (dive === 1) arrived?.();
  }

  function tick(now: number) {
    frame = requestAnimationFrame(tick);
    const passed = (now - last) / 1000;
    last = now;
    if (passed <= 0) return;
    const dt = Math.min(passed, 0.1);
    time += dt;
    draw(dt);
    // Trade resolution for smoothness on slower graphics.
    if (passed > 0.5) return;
    slow += passed;
    measured++;
    if (measured === 45 || slow > 0.9) {
      if (slow / measured > 0.0215 && quality > 0.45) {
        quality *= Math.max(0.6, Math.sqrt((0.0165 * measured) / slow));
        resize();
      }
      measured = slow = 0;
    }
  }
  function look(e: PointerEvent) {
    if (e.pointerType === "touch") return;
    pointer.set((e.clientX / width) * 2 - 1, 1 - (e.clientY / height) * 2);
  }

  resize();
  addEventListener("resize", resize);
  if (still) started();
  else {
    addEventListener("pointermove", look);
    // Compile before the first frame so the opening shot starts smoothly.
    void renderer.compileAsync(scene, camera).then(() => {
      if (frame === -1) return;
      last = performance.now();
      frame = requestAnimationFrame(tick);
      started();
    });
  }
  return {
    progress(a, b) {
      if (a === 1 && closedA < 1) {
        flash = Math.max(flash, 0.3);
        s.punch.v += 0.9;
      }
      if (b === 1 && closedB < 1) {
        flash = Math.max(flash, 0.45);
        s.punch.v += 1.2;
      }
      closedA = a;
      closedB = b;
    },
    key() {
      flick = -flick;
      s.a.v += flick * 0.7 * (1 - closedA * 0.8);
      s.b.v -= flick * 1.3 * (1 - closedB * 0.8);
      s.glow.v = Math.min(s.glow.v + 2.2, 4);
      drop((Math.random() - 0.3) * 1.6, Math.random() * 1.1, 0.5);
    },
    focus(field) {
      s.near.to = field ? 1 : 0;
      s.yaw.v += field === "password" ? -0.7 : field ? 0.7 : 0;
    },
    error() {
      alarm = 1;
      closedA = closedB = 0;
      s.a.v += 13;
      s.b.v -= 19;
      s.punch.v += 5;
      drop(0.3, 0.3, 1.8);
    },
    dive() {
      if (still) return Promise.resolve();
      closedA = closedB = 1;
      flash = 1;
      diving = time;
      return new Promise((done) => {
        // A hidden tab stops drawing; never hold the sign-in for it.
        const limit = setTimeout(done, 2400);
        arrived = () => {
          clearTimeout(limit);
          done();
        };
      });
    },
    dispose() {
      cancelAnimationFrame(frame);
      frame = -1;
      removeEventListener("resize", resize);
      removeEventListener("pointermove", look);
      for (const item of [outer, inner, core, haze, specks, pool])
        item.geometry.dispose();
      for (const item of [metal, ember, haze.material, dustMaterial])
        item.dispose();
      pool.dispose();
      environment.dispose();
      for (const pass of composer.passes) pass.dispose();
      composer.dispose();
      renderer.dispose();
    },
  };
}
