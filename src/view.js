import * as T from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { range } from "./import.js";

export const stops = [
  "8052ff",
  "415aff",
  "108aff",
  "00d4fa",
  "19ebc2",
  "83ef69",
  "ffe44a",
  "ff922e",
  "ff4845",
];
export const gradient =
  "linear-gradient(90deg," + stops.map((c) => "#" + c).join(",") + ")";
const palette = stops.map((c) => new T.Color("#" + c));

export const defaultPerspective = [0.44, -1, 0.61];

export function viewer(host, select) {
  let perspective = defaultPerspective,
    scaleUnit = "m";
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(42, 1, 0.01, 5000);
  camera.up.set(0, 0, 1);
  const canvas = document.createElement("canvas");
  host.append(canvas);
  const gl = canvas.getContext("webgl2", { antialias: true, alpha: true });
  const renderer = gl
    ? new T.WebGLRenderer({ canvas, context: gl, alpha: true, antialias: true })
    : null;
  const ctx = renderer ? null : canvas.getContext("2d");
  const orbit = new OrbitControls(camera, canvas);
  const material = new T.PointsMaterial({
    vertexColors: true,
    sizeAttenuation: false,
  });
  const cloud = new T.Points(new T.BufferGeometry(), material);
  const marker = new T.Mesh(
    new T.SphereGeometry(1, 16, 12),
    new T.MeshBasicMaterial({ color: 0xffffff, depthTest: false }),
  );
  marker.renderOrder = 3;
  marker.visible = false;
  scene.add(cloud, marker);
  let points = [],
    positions,
    colors,
    shift = new T.Vector3(),
    radius = 1,
    grid,
    mode = "orbit",
    down,
    queued = false,
    pose = "Perspective",
    center = new T.Vector3();
  let axes = true,
    gridOn = true;
  const overlay = document.querySelector("#overlay"),
    hud = overlay.getContext("2d");
  let w,
    h,
    dpr,
    autoFit = false;
  function request() {
    if (!queued) {
      queued = true;
      requestAnimationFrame(draw);
    }
  }
  orbit.addEventListener("change", request);
  orbit.addEventListener("start", () => {
    autoFit = false;
    pose = "Custom";
    document.querySelector("#pose").value = pose;
  });
  function resize() {
    const resized = w !== host.clientWidth || h !== host.clientHeight;
    w = host.clientWidth;
    h = host.clientHeight;
    if (!w || !h) return;
    dpr = Math.min(2, devicePixelRatio);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    if (renderer) {
      renderer.setPixelRatio(dpr);
      renderer.setSize(w, h, false);
    } else {
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    if (autoFit && resized && points.length)
      fit(pose === "Custom" ? undefined : pose);
    overlay.width = w * dpr;
    overlay.height = h * dpr;
    hud.setTransform(dpr, 0, 0, dpr, 0, 0);
    request();
  }
  new ResizeObserver(resize).observe(host);
  resize();
  function setMode(next) {
    mode = next;
    orbit.mouseButtons.LEFT = mode === "pan" ? T.MOUSE.PAN : T.MOUSE.ROTATE;
    orbit.touches.ONE = mode === "pan" ? T.TOUCH.PAN : T.TOUCH.ROTATE;
    canvas.style.cursor =
      mode === "pan" ? "grab" : mode === "inspect" ? "crosshair" : "move";
  }
  function setData(data, flip, reset, scan) {
    perspective = scan.perspective ?? defaultPerspective;
    scaleUnit = scan.unit;
    points = data;
    marker.visible = false;
    const bounds = ["x", "y", "z"].map((k) => range(points, k));
    if (!points.length) {
      cloud.visible = false;
      request();
      return;
    }
    cloud.visible = true;
    if (points[0].pan != null && reset)
      for (const axis of bounds) {
        axis[0] = Math.min(axis[0], 0);
        axis[1] = Math.max(axis[1], 0);
      }
    if (flip) bounds[1] = [-bounds[1][1], -bounds[1][0]];
    if (reset) shift.set(...bounds.map(([a, b]) => (a + b) / 2));
    center.set(...bounds.map(([a, b]) => (a + b) / 2)).sub(shift);
    positions = new Float32Array(points.length * 3);
    colors = new Float32Array(positions.length);
    for (let i = 0; i < data.length; i++) {
      const p = data[i],
        j = i * 3;
      positions[j] = p.x - shift.x;
      positions[j + 1] = (flip ? -p.y : p.y) - shift.y;
      positions[j + 2] = p.z - shift.z;
    }
    cloud.geometry.dispose();
    cloud.geometry = new T.BufferGeometry();
    cloud.geometry.setAttribute(
      "position",
      new T.BufferAttribute(positions, 3),
    );
    cloud.geometry.setAttribute("color", new T.BufferAttribute(colors, 3));
    radius = Math.max(0.05, ...bounds.map(([a, b]) => b - a));
    if (reset) {
      if (grid) {
        scene.remove(grid);
        grid.geometry.dispose();
        grid.material.dispose();
      }
      const step = nice(radius / 12);
      grid = new T.GridHelper(step * 36, 36, 0x516075, 0x394351);
      grid.rotation.x = Math.PI / 2;
      grid.position.set(
        -shift.x % step,
        -shift.y % step,
        bounds[2][0] - shift.z - radius * 0.018,
      );
      grid.material.transparent = true;
      grid.material.opacity = 0.32;
      // Let the reference plane fade into the background at its edges.
      grid.material.onBeforeCompile = (shader) => {
        shader.vertexShader =
          "varying vec3 gridPosition;\n" +
          shader.vertexShader.replace(
            "#include <begin_vertex>",
            "#include <begin_vertex>\n gridPosition=position;",
          );
        shader.fragmentShader =
          "varying vec3 gridPosition;\n" +
          shader.fragmentShader.replace(
            "#include <opaque_fragment>",
            "diffuseColor.a *= 1.0-smoothstep(" +
              (step * 6).toFixed(8) +
              "," +
              (step * 18).toFixed(8) +
              ",length(gridPosition));\n#include <opaque_fragment>",
          );
      };
      grid.material.customProgramCacheKey = () => String(step);
      scene.add(grid);
      fit("Perspective");
    }
    request();
  }
  function color(key, solid) {
    const [lo, hi] = range(points, key);
    const c = new T.Color(solid);
    for (let i = 0; i < points.length; i++) {
      if (key !== "solid") {
        const val = points[i][key];
        if (!Number.isFinite(val)) c.set("#abb4c0");
        else {
          const t =
            Math.pow(
              hi === lo ? 0.5 : (val - lo) / (hi - lo),
              key === "z" ? 0.66 : 1,
            ) *
            (palette.length - 1);
          const idx = Math.min(palette.length - 2, Math.floor(t));
          c.copy(palette[idx]).lerp(palette[idx + 1], t - idx);
        }
      }
      c.toArray(colors, i * 3);
    }
    if (points.length) cloud.geometry.attributes.color.needsUpdate = true;
    request();
    return [lo, hi];
  }
  function fit(next) {
    if (!points.length) return;
    const vec = next
      ? new T.Vector3(
          ...{
            Perspective: perspective,
            Top: [0, -0.00001, 1],
            Front: [0, -1, 0],
            Side: [1, 0, 0],
          }[next],
        )
      : camera.position.clone().sub(orbit.target);
    vec.normalize();
    orbit.target.copy(center);
    camera.position.copy(center).add(vec);
    camera.lookAt(center);
    const right = new T.Vector3(1, 0, 0).applyQuaternion(camera.quaternion);
    const up = new T.Vector3(0, 1, 0).applyQuaternion(camera.quaternion);
    const pt = new T.Vector3();
    let left = -Infinity,
      rightEdge = -Infinity,
      bottom = -Infinity,
      top = -Infinity;
    const slope = Math.tan((camera.fov * Math.PI) / 360);
    const halfX = slope * camera.aspect * 0.87;
    const halfY = slope * (h < 500 ? 0.62 : 0.73);
    // Find the closest framing frustum, accounting for each point's depth.
    const includeOrigin = next === "Perspective" && points[0].pan != null;
    for (let i = includeOrigin ? -3 : 0; i < positions.length; i += 3) {
      if (i < 0) pt.copy(shift).negate();
      else pt.fromArray(positions, i);
      pt.sub(center);
      const x = pt.dot(right),
        y = pt.dot(up),
        depth = pt.dot(vec);
      left = Math.max(left, depth * halfX - x);
      rightEdge = Math.max(rightEdge, depth * halfX + x);
      bottom = Math.max(bottom, depth * halfY - y);
      top = Math.max(top, depth * halfY + y);
    }
    const distance = Math.max(
      0.01,
      (left + rightEdge) / (2 * halfX),
      (bottom + top) / (2 * halfY),
    );
    orbit.target
      .addScaledVector(right, (rightEdge - left) / 2)
      .addScaledVector(up, (top - bottom) / 2);
    camera.position.copy(orbit.target).addScaledVector(vec, distance);
    autoFit = true;
    camera.near = radius * 0.00005;
    camera.far = radius * 500;
    camera.updateProjectionMatrix();
    orbit.minDistance = radius * 0.001;
    orbit.maxDistance = radius * 150;
    orbit.update();
    if (next) pose = next;
    document.querySelector("#pose").value = pose;
    request();
  }
  const matrix = new T.Matrix4(),
    temp = new T.Vector3();
  function project(v) {
    v.applyMatrix4(matrix);
    v.x = ((1 + v.x) * w) / 2;
    v.y = ((1 - v.y) * h) / 2;
    return v;
  }
  function line(a, b, color, width = 1) {
    hud.strokeStyle = color;
    hud.lineWidth = width;
    hud.beginPath();
    hud.moveTo(a.x, a.y);
    hud.lineTo(b.x, b.y);
    hud.stroke();
  }
  function nice(v) {
    const p = 10 ** Math.floor(Math.log10(v));
    return p * (v / p >= 5 ? 5 : v / p >= 2 ? 2 : 1);
  }
  function draw() {
    queued = false;
    camera.updateMatrixWorld();
    matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    const unit =
      (orbit.getDistance() * 2 * Math.tan((camera.fov * Math.PI) / 360)) / h;
    if (grid) grid.visible = gridOn;
    marker.scale.setScalar(unit * 4);
    hud.clearRect(0, 0, w, h);
    if (renderer) renderer.render(scene, camera);
    else drawCPU();
    hud.font = "600 11px Inter Variable, sans-serif";
    if (axes) {
      const origin = project(temp.copy(shift).negate());
      if (points.length && origin.z < 1 && origin.z > -1) {
        hud.strokeStyle = "#ffffffba";
        hud.lineWidth = 1.5;
        hud.beginPath();
        hud.arc(origin.x, origin.y, 5, 0, 7);
        hud.stroke();
        hud.fillStyle = "white";
        hud.fillRect(origin.x - 1, origin.y - 1, 2, 2);
        if (points[0].pan != null)
          hud.fillText("Scanner", origin.x + 10, origin.y + 4);
      }
      const root = { x: 57, y: h - 84 };
      const rotation = camera.quaternion.clone().invert();
      ["#ff7279", "#67dfa4", "#65aaff"].forEach((color, i) => {
        const v = temp
          .set(0, 0, 0)
          .setComponent(i, 1)
          .applyQuaternion(rotation);
        const end = { x: root.x + 28 * v.x, y: root.y - 28 * v.y };
        line(root, end, color, 2);
        hud.fillStyle = color;
        hud.beginPath();
        hud.arc(end.x, end.y, 3, 0, 7);
        hud.fill();
        hud.fillText("XYZ"[i], end.x + 10 * v.x - 3, end.y - 11 * v.y + 4);
      });
      hud.fillStyle = "#d5dae2";
      hud.beginPath();
      hud.arc(root.x, root.y, 4, 0, 7);
      hud.fill();
    }
    const m = nice(unit * 97),
      bar = m / unit;
    hud.fillStyle = "#c3cad4";
    hud.fillRect(24, h - 24, bar, 1);
    for (const x of [24, 24 + bar]) hud.fillRect(x, h - 28, 1, 5);
    const txt = Number(m.toPrecision(3)) + " " + scaleUnit;
    hud.fillText(txt, 24 + (bar - hud.measureText(txt).width) / 2, h - 31);
  }
  function drawCPU() {
    ctx.clearRect(0, 0, w, h);
    if (gridOn && grid) {
      const p = grid.geometry.attributes.position;
      for (let i = 0; i < p.count; i += 2) {
        const a = project(
          grid.localToWorld(new T.Vector3().fromBufferAttribute(p, i)),
        );
        const b = project(
          grid.localToWorld(new T.Vector3().fromBufferAttribute(p, i + 1)),
        );
        if (a.z < 1 && b.z < 1) line(a, b, "#39435155");
      }
    }
    const s = material.size,
      c = new T.Color();
    for (let i = 0; i < points.length * 3; i += 3) {
      const v = project(temp.fromArray(positions, i));
      if (v.z > 1 || v.z < -1 || v.x < 0 || v.x > w || v.y < 0 || v.y > h)
        continue;
      ctx.fillStyle = c.fromArray(colors, i).getStyle();
      ctx.fillRect(v.x - s / 2, v.y - s / 2, s, s);
    }
    if (marker.visible) {
      const v = project(temp.copy(marker.position));
      ctx.fillStyle = "white";
      ctx.fillRect(v.x - 4, v.y - 4, 8, 8);
    }
  }
  canvas.addEventListener(
    "pointerdown",
    (e) => (down = [e.clientX, e.clientY]),
  );
  canvas.addEventListener("pointerup", (e) => {
    if (
      !down ||
      e.button !== 0 ||
      Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 4
    )
      return;
    const rect = canvas.getBoundingClientRect();
    let best = -1,
      depth = Infinity;
    for (let i = 0; i < points.length; i++) {
      const v = project(temp.fromArray(positions, 3 * i));
      if (
        v.z < depth &&
        v.z < 1 &&
        v.z > -1 &&
        Math.hypot(v.x - e.clientX + rect.left, v.y - e.clientY + rect.top) <
          (mode === "inspect" ? 12 : 6)
      ) {
        best = i;
        depth = v.z;
      }
    }
    marker.visible = best >= 0;
    if (marker.visible) marker.position.fromArray(positions, 3 * best);
    select(points[best]);
    request();
  });
  return {
    setData,
    fit,
    color,
    setMode,
    clear() {
      marker.visible = false;
      request();
    },
    zoom(s) {
      autoFit = false;
      const delta = camera.position.clone().sub(orbit.target).multiplyScalar(s);
      camera.position.copy(orbit.target).add(delta);
      orbit.update();
      request();
    },
    style(size, g, a) {
      material.size = size;
      gridOn = g;
      axes = a;
      request();
    },
  };
}
