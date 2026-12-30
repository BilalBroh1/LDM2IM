import { readFile } from "node:fs/promises";
import test from "node:test";
import assert from "node:assert/strict";
import { parseText, prepare, filter, load, serialize } from "./src/import.js";

const header = "pan_deg,tilt_deg,distance_cm,strength,valid";
const all = { min: 0, max: Infinity };
test("scanner conversion preserves commanded angles and centimetres", () => {
  const [scan] = parseText(
    header + "\n0,0,250,99,1\n90,0,120,65535,1\n-119.025,-10,50,,1",
  );
  const [x, y, p] = scan.points;
  assert.equal(x.x, 2.5);
  assert.equal(y.y, 1.2);
  assert.equal(p.pan, -119.025);
  assert.equal(p.z, 0.5 * Math.sin((-10 * Math.PI) / 180));
  assert(Number.isNaN(p.signal));
  assert.equal(prepare(scan).tilts, 2);
  assert.equal(scan.pans, 3);
});
test("scan markers, repeated headers, malformed lines, missing fields and interruption", () => {
  const [first, second] = parseText(
    [
      "# SCAN_BEGIN",
      header,
      "",
      header,
      "0,0,100,123,1",
      "-116,20,,,0",
      "3,4,,200,1",
      "0,4,-1,100,1",
      "bad serial",
      "1,2,NaN,4,1",
      "1,,1,1,1",
      "# SCAN_END",
      "# CENTRED",
      "# SCAN_BEGIN",
      "0,0,12,1,1",
    ].join("\r\n"),
  );
  assert.equal(first.points.length, 1);
  assert.equal(first.invalid, 3);
  assert.equal(first.malformed, 3);
  assert.equal(second.points.length, 1);
  assert.equal(second.points[0].r, 0.12);
});
test("17,200 rows with 119 unique positions at one tilt", () => {
  const [scan] = parseText(
    Array.from(
      { length: 17200 },
      (_, i) => (i < 119 ? i : i % 3) + ",-4,150,1100,1",
    ).join("\n"),
  );
  prepare(scan);
  assert.equal(scan.duplicates, 17081);
  assert.equal(scan.tilts, 1);
  assert.equal(filter(scan, { ...all, unique: true }).length, 119);
  assert.equal(filter(scan, all).length, 17200);
});
test("complete alternating sweep at 241 positions and 21 levels", () => {
  const lines = [header];
  for (let t = -10; t <= 10; t++)
    for (let i = -120; i <= 120; i++)
      lines.push(
        [t % 2 ? i : -i, t > 0 ? t * 2 : t, 100 + i * 0.1, 220, 1].join(","),
      );
  const s = prepare(parseText(lines.join("\n"))[0]);
  assert.deepEqual(
    [s.pans, s.tilts, s.points.length, s.duplicates],
    [241, 21, 5061, 0],
  );
});
test("filtering and flipping do not mutate the measurements", () => {
  const [scan] = parseText(
    "90,0,100,120,1\n90,0,100,140,1\n0,0,100,150,1\n0,0,100,110,1\n0,0,1200,140,1",
  );
  prepare(scan);
  assert.equal(filter(scan, { ...all, outliers: true }).length, 4);
  const points = filter(scan, { min: 1, max: 1, signal: 135 });
  assert.equal(points.length, 2);
  const csv = serialize(points, true, false);
  assert.match(csv, /,-1,0,90,0,100,140,1/);
  assert.equal(parseText(csv)[0].points[0].y, -1);
  assert.equal(scan.points[1].y, 1);
  assert.match(serialize(points, false, true), /element vertex 2/);
});
test("Cartesian XYZ and text include optional intensity", async () => {
  const file = new File(["x,y,z,intensity\n1,2,3,50\n1,2,3,50"], "points.csv");
  const [scan] = await load(file);
  assert.equal(scan.duplicates, 1);
  assert.equal(scan.points[0].signal, 50);
  const [xyz] = parseText("1 2 3 4 1", "xyz");
  assert.equal(xyz.points[0].z, 3);
  await assert.rejects(
    load(new File(["# bad\n1,2,,,0"], "bad.txt")),
    /No usable points/,
  );
});

test("bundled PCD demos load with the original point counts", async () => {
  for (const [name, count] of Object.entries({
    ism_test_wolf: 3400,
    ism_test_horse: 3400,
    ism_test_cat: 3400,
    lamppost: 1771,
    car6: 10031,
  })) {
    const bytes = await readFile(
      new URL(`./samples/${name}.pcd`, import.meta.url),
    );
    const [scan] = await load(new File([bytes], name + ".pcd"));
    assert.equal(scan.points.length, count, name);
    assert.equal(scan.invalid, 0, name);
  }
});
