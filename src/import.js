const limit = 2_000_000;
const number = (s) =>
  s != null && /^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(s)
    ? Number(s)
    : NaN;
const blank = (polar) => ({
  polar,
  points: [],
  invalid: 0,
  malformed: 0,
  duplicates: 0,
});
const checkCount = (n) => {
  if (n > limit)
    throw Error(
      "Please split this file into scans with up to 2 million points per file.",
    );
};

export function parseText(text, ext = "csv") {
  const lines = text.split(/\r\n?|\n/);
  const split = (line) =>
    line.includes(",") || line.includes(";")
      ? line.split(/[,;]/).map((s) => s.trim().replace(/^"(.*)"$/, "$1"))
      : line.split(/\s+/);
  const clean = (s) => s.trim().toLowerCase();
  const header = lines.find((s) =>
    /^(?:"?pan_deg"?|"?x(?:_m)?"?)[,;\s]/.test(clean(s)),
  );
  const polar =
    ext !== "xyz" &&
    (header
      ? split(clean(header))[0] === "pan_deg"
      : lines.some((line) => {
          const row = split(line.trim());
          return (
            row.length === 5 &&
            row.slice(0, 2).every((s) => Number.isFinite(number(s))) &&
            [0, 1].includes(number(row[4]))
          );
        }));
  const scans = [];
  let scan = blank(polar),
    seen = new Set(),
    count = 0,
    signalIndex = -1;
  const finish = () => {
    if (scan.points.length || scan.invalid) scans.push(scan);
    else if (scan.malformed) {
      if (!scans.length) return;
      scans.at(-1).malformed += scan.malformed;
    }
    scan = blank(polar);
    seen = new Set();
  };
  for (const line of lines) {
    const s = line.trim();
    if (/^#?\s*SCAN_(BEGIN|END)\b/i.test(s)) {
      finish();
      continue;
    }
    if (!s || s.startsWith("#") || s.startsWith("//")) continue;
    const row = split(s);
    if (row[0].toLowerCase() === "pan_deg") continue;
    if (/^x(_m)?$/i.test(row[0])) {
      signalIndex = row.findIndex((t) =>
        /^(strength|intensity|signal)$/i.test(t),
      );
      continue;
    }
    const [a, b, c, d, v] = row.map(number);
    if (!Number.isFinite(a) || !Number.isFinite(b)) {
      scan.malformed++;
      continue;
    }
    let point;
    if (polar) {
      if (
        row.length !== 5 ||
        ![0, 1].includes(v) ||
        (row[2] && !Number.isFinite(c)) ||
        (row[3] && !Number.isFinite(d))
      ) {
        scan.malformed++;
        continue;
      }
      const key = [a, b, c, d, v].join(",");
      const duplicate = seen.has(key);
      if (duplicate) scan.duplicates++;
      seen.add(key);
      if (!v || !(c > 0)) {
        scan.invalid++;
        continue;
      }
      const pan = ((a % 360) * Math.PI) / 180,
        tilt = ((b % 360) * Math.PI) / 180,
        r = c / 100,
        h = r * Math.cos(tilt);
      point = {
        x: h * Math.cos(pan),
        y: h * Math.sin(pan),
        z: r * Math.sin(tilt),
        pan: a,
        tilt: b,
        cm: c,
        r,
        signal: d,
        duplicate,
      };
    } else {
      if (!Number.isFinite(c)) {
        scan.malformed++;
        continue;
      }
      const key = row.join(",");
      const duplicate = seen.has(key);
      if (duplicate) scan.duplicates++;
      seen.add(key);
      point = {
        x: a,
        y: b,
        z: c,
        signal:
          signalIndex >= 0
            ? number(row[signalIndex])
            : row.length === 4
              ? d
              : NaN,
        duplicate,
      };
    }
    checkCount(++count);
    scan.points.push(point);
  }
  finish();
  return scans;
}

async function parseLas(buffer, scan) {
  let view = new DataView(buffer);
  if (buffer.byteLength < 227 || view.getUint32(0) !== 0x4c415346)
    throw Error("Missing LAS file header.");
  const offset = view.getUint32(96, true),
    stride = view.getUint16(105, true);
  const count =
    view.getUint32(107, true) ||
    (view.getUint8(25) >= 4 ? Number(view.getBigUint64(247, true)) : 0);
  checkCount(count);
  const scale = [131, 139, 147].map((i) => view.getFloat64(i, true));
  const base = [155, 163, 171].map((i) => view.getFloat64(i, true));
  if (
    offset < 227 ||
    offset >= buffer.byteLength ||
    stride < 20 ||
    stride > 65535
  )
    throw Error("Invalid LAS record layout.");
  function read(i) {
    const get = (k) => view.getInt32(i + k * 4, true) * scale[k] + base[k];
    scan.points.push({
      x: get(0),
      y: get(1),
      z: get(2),
      signal: view.getUint16(i + 12, true),
    });
  }
  if (view.getUint8(104) & 128) {
    const [{ createLazPerf }, { default: wasm }] = await Promise.all([
      import("laz-perf/lib/web/index.js"),
      import("laz-perf/lib/web/laz-perf.wasm?url"),
    ]);
    const lib = await createLazPerf({ locateFile: () => wasm });
    const file = lib._malloc(buffer.byteLength),
      row = lib._malloc(stride),
      reader = new lib.LASZip();
    try {
      lib.HEAPU8.set(new Uint8Array(buffer), file);
      reader.open(file, buffer.byteLength);
      if (reader.getPointLength() !== stride || reader.getCount() !== count)
        throw Error("Unsupported LAZ records.");
      for (let i = 0; i < count; i++) {
        reader.getPoint(row);
        if (view.buffer !== lib.HEAPU8.buffer)
          view = new DataView(lib.HEAPU8.buffer);
        read(row);
      }
    } finally {
      reader.delete();
      lib._free(row);
      lib._free(file);
    }
  } else {
    if (offset + count * stride > buffer.byteLength)
      throw Error("The LAS file is incomplete.");
    for (let i = 0; i < count; i++) read(offset + i * stride);
  }
}

export async function load(file, format) {
  const ext = file.name.split(".").pop().toLowerCase();
  if (file.size > 128 * 1024 * 1024)
    throw Error("Please choose a file under 128 MB.");
  let scans;
  if (["txt", "csv", "xyz"].includes(ext)) {
    scans = parseText(await file.text(), format === "xyz" ? "xyz" : ext);
  } else {
    const scan = blank(false);
    const buffer = await file.arrayBuffer();
    if (["las", "laz"].includes(ext)) await parseLas(buffer, scan);
    else if (["ply", "pcd"].includes(ext)) {
      let geom;
      if (ext === "ply") {
        const { PLYLoader } = await import("three/addons/loaders/PLYLoader.js");
        const loader = new PLYLoader();
        const header = new TextDecoder()
          .decode(buffer.slice(0, 4096))
          .split("end_header")[0];
        const signal = header.match(
          /property \w+ (intensity|strength)\b/i,
        )?.[1];
        if (signal)
          loader.setCustomPropertyNameMapping({ intensity: [signal] });
        geom = loader.parse(buffer);
      } else {
        const { PCDLoader } = await import("three/addons/loaders/PCDLoader.js");
        geom = new PCDLoader().parse(buffer).geometry;
      }
      const { position: p, intensity } = geom.attributes;
      checkCount(p.count);
      for (let i = 0; i < p.count; i++)
        scan.points.push({
          x: p.getX(i),
          y: p.getY(i),
          z: p.getZ(i),
          signal: intensity?.getX(i),
        });
      geom.dispose();
    } else throw Error("Choose CSV, TXT, XYZ, PLY, PCD, LAS or LAZ.");
    const seen = new Set();
    scan.points = scan.points.filter((p) => {
      if (![p.x, p.y, p.z].every(Number.isFinite)) {
        scan.invalid++;
        return false;
      }
      const key = [p.x, p.y, p.z, p.signal].join(",");
      p.duplicate = seen.has(key);
      if (p.duplicate) scan.duplicates++;
      seen.add(key);
      return true;
    });
    scans = [scan];
  }
  if (!scans.some((s) => s.points.length))
    throw Error(
      "No usable points found. Check the file format and measurement values.",
    );
  return scans;
}

export function range(points, key) {
  let min = Infinity,
    max = -Infinity;
  for (const p of points)
    if (Number.isFinite(p[key])) {
      min = Math.min(min, p[key]);
      max = Math.max(max, p[key]);
    }
  return [min, max];
}

export function prepare(scan) {
  const pts = scan.points;
  if (scan.polar) {
    scan.pans = new Set(pts.map((p) => p.pan)).size;
    scan.tilts = new Set(pts.map((p) => p.tilt)).size;
  }
  for (const p of pts) p.r ??= Math.hypot(p.x, p.y, p.z);
  scan.dist = range(pts, "r");
  scan.signal = range(pts, "signal");
  // Tukey fences flag extreme radial measurements without changing the source.
  const sorted = Float64Array.from(pts, (p) => p.r).sort();
  const q1 = sorted[Math.floor(sorted.length * 0.25)],
    q3 = sorted[Math.floor(sorted.length * 0.75)];
  const margin = 1.5 * (q3 - q1);
  scan.fence = [q1 - margin, q3 + margin];
  return scan;
}

export function filter(scan, opts) {
  return scan.points.filter(
    (p) =>
      (!opts.unique || !p.duplicate) &&
      (!opts.outliers || (p.r >= scan.fence[0] && p.r <= scan.fence[1])) &&
      p.r >= opts.min &&
      p.r <= opts.max &&
      (opts.signal == null || p.signal >= opts.signal),
  );
}

export function serialize(points, flip, ply) {
  const polar = points[0].pan != null;
  const lines = [
    ply
      ? `ply\nformat ascii 1.0\nelement vertex ${points.length}\nproperty double x\nproperty double y\nproperty double z\nend_header`
      : "x,y,z," +
        (polar ? "pan_deg,tilt_deg,distance_cm,strength,valid" : "intensity"),
  ];
  for (const p of points) {
    const xyz = [p.x, flip ? -p.y : p.y, p.z];
    const s = Number.isFinite(p.signal) ? p.signal : "";
    lines.push(
      ply
        ? xyz.join(" ")
        : [...xyz, ...(polar ? [p.pan, p.tilt, p.cm, s, 1] : [s])].join(","),
    );
  }
  return lines.join("\n") + "\n";
}
