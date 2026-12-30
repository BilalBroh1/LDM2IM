import "@fontsource-variable/inter";
import "./style.css";
import {
  createIcons,
  LayoutGrid,
  Keyboard,
  Download,
  ChevronDown,
  Upload,
  Orbit,
  Hand,
  Crosshair,
  Box,
  Maximize,
  Minimize,
  Plus,
  Minus,
  Scan,
  RotateCcw,
  Mouse,
  MousePointer2,
  X,
  ScanLine,
  FileBox,
  SlidersHorizontal,
  Layers,
  ListFilter,
  CloudUpload,
} from "lucide";
import { viewer, gradient } from "./view.js";
import notices from "../samples/NOTICES.txt?raw";
import { setupGallery } from "./gallery.js";
import { range, load, prepare, filter, serialize } from "./import.js";

const $ = (id) => document.getElementById(id);
const icons = {
  LayoutGrid,
  Keyboard,
  Download,
  ChevronDown,
  Upload,
  Orbit,
  Hand,
  Crosshair,
  Box,
  Maximize,
  Minimize,
  Plus,
  Minus,
  Scan,
  RotateCcw,
  Mouse,
  MousePointer2,
  X,
  ScanLine,
  FileBox,
  SlidersHorizontal,
  Layers,
  ListFilter,
  CloudUpload,
};
createIcons({ icons });
$("notices").textContent = notices;
let scans, scan, source, displayed;
const fmt = (v, n = 2) =>
  Number.isFinite(v)
    ? v.toLocaleString("en-US", { maximumFractionDigits: n })
    : "—";
const span = (r, unit) => r.map((v) => fmt(v)).join(" – ") + unit;
const dl = (el, entries) => {
  el.replaceChildren();
  for (const [label, val] of Object.entries(entries)) {
    const term = document.createElement("dt"),
      desc = document.createElement("dd");
    term.textContent = label;
    desc.textContent = val;
    el.append(term, desc);
  }
};
const unitSuffix = () => " " + scan.unit;
function select(p) {
  $("info").hidden = !p;
  if (!p) return;
  dl($("info").querySelector("dl"), {
    X: fmt(p.x, 4) + unitSuffix(),
    Y: fmt($("flip").checked ? -p.y : p.y, 4) + unitSuffix(),
    Z: fmt(p.z, 4) + unitSuffix(),
    Distance: p.cm != null ? fmt(p.cm) + " cm" : fmt(p.r, 4) + unitSuffix(),
    ...(scan.polar
      ? {
          "Pan (raw)": fmt(p.pan, 4) + "°",
          "Tilt (raw)": fmt(p.tilt, 4) + "°",
          Valid: 1,
        }
      : {}),
    Strength: fmt(p.signal),
  });
}
const view = viewer($("viewport"), select);
view.setMode("orbit");
$("dismiss").onclick = () => {
  view.clear();
  select(null);
};
$("gradient").style.background = gradient;
function recolor() {
  const key = $("color").value;
  const values = view.color(key, $("solid").value);
  $("legend").hidden = key === "solid" || !displayed.length;
  $("solidRow").hidden = key !== "solid";
  $("legend")
    .querySelectorAll("span")
    .forEach(
      (span, i) =>
        (span.textContent =
          fmt(values[i]) + (key === "signal" ? "" : unitSuffix())),
    );
}
function style() {
  const size = +$("size").value;
  $("px").textContent = size + " px";
  $("size").style.background =
    "linear-gradient(90deg,var(--mint) " +
    ((size - 1) * 100) / 7 +
    "%,#383f49 0)";
  view.style(size, $("grid").checked, $("axes").checked);
}
function render(reset = false) {
  const num = (id, fallback) => ($(id).value === "" ? fallback : +$(id).value);
  const opts = {
    unique: $("unique").checked,
    outliers: $("outliers").checked,
    min: num("low", 0),
    max: num("high", Infinity),
    signal: num("strength", null),
  };
  const flip = $("flip").checked;
  $("applied").hidden = !(
    opts.unique ||
    opts.outliers ||
    opts.min ||
    opts.max < Infinity ||
    opts.signal != null ||
    flip
  );
  displayed = $("applied").hidden ? scan.points : filter(scan, opts);
  $("empty").hidden = !!displayed.length;
  document
    .querySelectorAll("[data-format]:not([data-format=raw])")
    .forEach((b) => (b.disabled = !displayed.length));
  const values = {
    Points:
      fmt(displayed.length) +
      (displayed.length === scan.points.length
        ? ""
        : " / " + fmt(scan.points.length)),
  };
  if (displayed.length) {
    values["Distance range"] = span(range(displayed, "r"), unitSuffix());
    values["Elevation"] = span(range(displayed, "z"), unitSuffix());
  }
  if (scan.polar) {
    values["Pan positions"] = fmt(scan.pans);
    values["Tilt levels"] = fmt(scan.tilts);
    if (scan.points.length) {
      values["Pan range"] = span(range(scan.points, "pan"), "°");
      values["Tilt range"] = span(range(scan.points, "tilt"), "°");
    }
  }
  if (!scan.demo) {
    Object.assign(values, {
      "File format": source.name.split(".").pop().toUpperCase(),
      "Invalid readings": fmt(scan.invalid),
      "Malformed lines": fmt(scan.malformed),
      Duplicates: fmt(scan.duplicates),
    });
  }
  dl($("stats"), values);
  select(null);
  view.setData(displayed, flip, reset, scan);
  recolor();
  style();
}
function switchScan(i) {
  scan = prepare(scans[i]);
  scan.unit ??= "m";
  $("distanceUnit").textContent = scan.unit;
  $("filterForm").reset();
  $("flipRow").hidden = !scan.polar;
  $("warning").hidden = scan.tilts !== 1;
  $("warning").textContent =
    "One tilt level captured. This scan shows a single slice.";
  const missing = !Number.isFinite(scan.signal[0]);
  $("strength").disabled = missing;
  $("color").options[2].disabled = missing;
  $("color").value = "z";
  $("size").value = scan.points.length < 20000 ? 4 : 1.5;
  render(true);
  $("panel").scrollTop = 0;
}
function open(scansIn, file, sampleName) {
  scans = scansIn;
  source = file;
  $("name").textContent = sampleName ?? file.name;
  $("name").title = $("name").textContent;
  $("sample").hidden = !sampleName;
  document.querySelector("[data-format=raw]").hidden = !file;
  $("scans").replaceChildren(
    ...scans.map(
      (s, i) =>
        new Option(
          "Scan " + (i + 1) + " · " + fmt(s.points.length) + " points",
          i,
        ),
    ),
  );
  $("scans").hidden = scans.length < 2;
  $("scans").selectedIndex = scans.findIndex((s) => s.points.length);
  switchScan($("scans").selectedIndex);
}
$("scans").onchange = () => switchScan($("scans").selectedIndex);
$("color").onchange = $("solid").oninput = recolor;
for (const id of ["grid", "axes", "size"]) $(id).oninput = style;
$("filterForm").oninput = (e) => render(e.target === $("flip"));
$("filterForm").onsubmit = (e) => e.preventDefault();

$("filterForm").querySelector("button").onclick = (e) => {
  e.preventDefault();
  const reset = $("flip").checked;
  $("filterForm").reset();
  render(reset);
};
$("filters").ontoggle = () => {
  if ($("filters").open) $("filters").scrollIntoView({ block: "nearest" });
};
for (const btn of document.querySelectorAll("[data-mode]")) {
  btn.onclick = () => {
    const mode = btn.dataset.mode;
    document.querySelector("#tools .active").classList.remove("active");
    btn.classList.add("active");
    view.setMode(mode);
    $("drag").textContent = {
      inspect: "Click to inspect",
      orbit: "Drag to orbit",
      pan: "Drag to pan",
    }[mode];
  };
}
$("pose").onchange = () => view.fit($("pose").value);
$("fit").onclick = () => view.fit();
$("reset").onclick = () => view.fit("Perspective");
$("plus").onclick = () => view.zoom(0.8);
$("minus").onclick = () => view.zoom(1.25);
$("expand").onclick = () => {
  const full = document.body.classList.toggle("expanded");
  $("expand").innerHTML = full
    ? '<i data-lucide="minimize"></i>'
    : '<i data-lucide="maximize"></i>';
  $("expand").title = full ? "Exit expanded view" : "Expand viewer";
  $("expand").setAttribute("aria-label", $("expand").title);
  createIcons({ icons, root: $("expand") });
};
window.addEventListener("keydown", (e) => {
  if (
    document.querySelector("dialog[open]") ||
    e.ctrlKey ||
    e.metaKey ||
    e.target.matches("input,select")
  )
    return;
  if (e.key === "Escape") {
    if (!$("menu").hidden) menu(false);
    else if (!$("info").hidden) $("dismiss").click();
    else if (document.body.classList.contains("expanded")) $("expand").click();
    return;
  }
  const key = e.key.toLowerCase();
  const mode = { o: "orbit", p: "pan", i: "inspect" }[key];
  if (mode) document.querySelector("[data-mode=" + mode + "]").click();
  const id = { r: "reset", f: "fit", "+": "plus", "=": "plus", "-": "minus" }[
    key
  ];
  if (id) $(id).click();
});
function menu(show) {
  $("menu").hidden = !show;
  $("export").setAttribute("aria-expanded", String(show));
}
$("export").onclick = () => menu($("menu").hidden);
document.addEventListener("click", (e) => {
  if (!e.target.closest(".anchor")) menu(false);
});
for (const btn of document.querySelectorAll("[data-format]")) {
  btn.onclick = () => {
    menu(false);
    const type = btn.dataset.format;
    const blob =
      type === "raw"
        ? source
        : new Blob([serialize(displayed, $("flip").checked, type === "ply")], {
            type: "text/plain",
          });
    const a = document.createElement("a");
    a.download =
      type === "raw"
        ? source.name
        : $("name").textContent.replace(/\.[^.]+$/, "") + "-points." + type;
    a.href = URL.createObjectURL(blob);
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  };
}
document
  .querySelectorAll("dialog .close")
  .forEach((b) => (b.onclick = () => b.closest("dialog").close()));
$("help").onclick = () => $("helpDialog").showModal();
$("upload").onclick = () => {
  $("error").textContent = "";
  $("uploadDialog").showModal();
};
$("browse").onclick = () => $("file").click();
const showGallery = setupGallery($("gallery"), $("cards"), open);
$("examples").onclick = showGallery;
$("demo").onclick = () => {
  $("uploadDialog").close();
  showGallery();
};
let loading = false;
async function upload(file) {
  if (!file || loading) return;
  loading = true;
  const dialog = $("uploadDialog");
  if (!dialog.open) dialog.showModal();
  $("error").textContent = "Reading " + file.name + "…";
  $("browse").disabled = $("demo").disabled = true;
  try {
    const data = await load(file, $("format").value);
    open(data, file);
    dialog.close();
  } catch (e) {
    $("error").textContent = e.message || "Could not read this scan.";
  } finally {
    loading = false;
    $("browse").disabled = $("demo").disabled = false;
    $("file").value = "";
  }
}
$("file").onchange = () => upload($("file").files[0]);
window.ondragover = (e) => {
  e.preventDefault();
  $("drop").hidden = !!document.querySelector("dialog[open]");
};
window.ondragleave = (e) => {
  if (!e.relatedTarget) $("drop").hidden = true;
};
window.ondrop = (e) => {
  e.preventDefault();
  $("drop").hidden = true;
  $("helpDialog").close();
  $("gallery").close();
  upload(e.dataTransfer.files[0]);
};
