import { Vector3 } from "three";
import { alpine } from "./demo.js";
import { load, range } from "./import.js";
import { defaultPerspective, stops } from "./view.js";
import wolf from "../samples/ism_test_wolf.pcd?url";
import horse from "../samples/ism_test_horse.pcd?url";
import cat from "../samples/ism_test_cat.pcd?url";
import lamp from "../samples/lamppost.pcd?url";
import cars from "../samples/car6.pcd?url";

const profile = { perspective: [1, -0.36, 0.21], unit: "u" };
const objects = [
  ["Wolf", wolf, "ism_test_wolf.pcd", profile],
  ["Horse", horse, "ism_test_horse.pcd", profile],
  ["Cat", cat, "ism_test_cat.pcd", profile],
  ["Lamppost", lamp, "lamppost.pcd", { perspective: [0.44, -1, 0.12] }],
  ["Car 6", cars, "car6.pcd", { perspective: [0.94, 0.15, 0.64] }],
];

// Project a small subset of each scan onto the card without extra WebGL contexts.
function thumbnail({ points, perspective = defaultPerspective }) {
  const canvas = document.createElement("canvas");
  canvas.width = 360;
  canvas.height = 222;
  canvas.setAttribute("aria-hidden", "true");
  const ctx = canvas.getContext("2d");
  const direction = new Vector3(...perspective).normalize();
  const right = new Vector3(0, 0, 1).cross(direction).normalize();
  const up = direction.clone().cross(right);
  const projected = [];
  const step = Math.ceil(points.length / 20000);
  for (let i = 0; i < points.length; i += step) {
    const p = points[i];
    projected.push({ x: right.dot(p), y: up.dot(p), z: p.z });
  }
  const [x0, x1] = range(projected, "x");
  const [y0, y1] = range(projected, "y");
  const [z0, z1] = range(projected, "z");
  const scale = Math.min(328 / (x1 - x0), 196 / (y1 - y0));
  for (const p of projected) {
    const height = ((p.z - z0) / (z1 - z0)) ** 0.66;
    ctx.fillStyle = "#" + stops[Math.round(height * (stops.length - 1))];
    ctx.fillRect(
      179 + (p.x - (x0 + x1) / 2) * scale,
      110 - (p.y - (y0 + y1) / 2) * scale,
      2,
      2,
    );
  }
  return canvas;
}

export function setupGallery(dialog, cards, open) {
  const ridge = alpine();
  open([ridge], undefined, "Alpine Ridge");

  function card(name, scan, file) {
    const button = document.createElement("button");
    const count = document.createElement("small");
    count.textContent = scan.points.length.toLocaleString("en-US") + " points";
    button.append(thumbnail(scan), name, count);
    button.onclick = () => {
      open([scan], file, name);
      dialog.close();
    };
    return button;
  }

  async function addObject([name, url, filename, settings]) {
    const slot = document.createElement("div");
    slot.textContent = "Loading " + name + "…";
    cards.append(slot);
    try {
      const response = await fetch(url);
      if (!response.ok) throw Error(response.statusText);
      const file = new File([await response.blob()], filename);
      const [scan] = await load(file);
      scan.demo = true;
      Object.assign(scan, settings);
      slot.replaceWith(card(name, scan, file));
    } catch (error) {
      slot.textContent = name + " unavailable";
      slot.setAttribute("role", "alert");
      console.error(filename, error);
    }
  }

  return () => {
    if (!cards.childElementCount) {
      cards.append(card("Alpine Ridge", ridge));
      objects.forEach(addObject);
    }
    dialog.showModal();
  };
}
