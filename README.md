# LDM2IM · LiDAR Dot Map to Interactive Model

Explore LiDAR scans as interactive 3D point clouds in your browser. Open ESP32 captures, inspect individual measurements, filter points and export CSV or PLY files. All processing stays on your device.

![LDM2IM displaying the Alpine Ridge point cloud colored by elevation, with scan details and display controls](docs/viewer.jpg)

## Run locally

Install [Git](https://git-scm.com/) and [Node.js](https://nodejs.org/) with npm. Node.js 24 is recommended. Node.js 22.12 or later in the 22.x series also works.

```sh
git clone https://github.com/BilalBroh1/LDM2IM.git
cd LDM2IM
npm ci
npm run dev
```

Open the address Vite prints in the terminal, usually [http://localhost:5173](http://localhost:5173). Press **Ctrl+C** to stop the server. To start it again, run `npm run dev` from the project folder.

If you already cloned the repository, run these commands from the project folder on `main` to get the latest version.

```sh
git pull --ff-only origin main
npm ci
npm run dev
```

## Try a demo

The viewer opens with **Alpine Ridge**, a generated landscape. Select **Demos** in the header or **Upload scan → Browse demos** to switch scenes. Try **Car 6** and choose **Top** to see the two parked cars side by side.

![Demo gallery with previews of Alpine Ridge, Wolf, Horse, Cat, Lamppost and Car 6](docs/demos.png)

| Demo | Points | Source |
| --- | ---: | --- |
| Alpine Ridge | 246,807 | [Landscape generator](src/demo.js) |
| Wolf | 3,400 | [ism_test_wolf.pcd](samples/ism_test_wolf.pcd) |
| Horse | 3,400 | [ism_test_horse.pcd](samples/ism_test_horse.pcd) |
| Cat | 3,400 | [ism_test_cat.pcd](samples/ism_test_cat.pcd) |
| Lamppost | 1,771 | [lamppost.pcd](samples/lamppost.pcd) |
| Car 6 | 10,031 | [car6.pcd](samples/car6.pcd) |

The animal models use model units (`u`) because their physical scale is unknown. The five PCD files come from the [Point Cloud Library](samples/NOTICES.txt). Select **Export → Original file** to save a copy of any of them.

## Navigate the viewer

| Action | Mouse or keyboard | Touch |
| --- | --- | --- |
| Orbit | Left-drag in Orbit mode (`O`) | Drag with one finger |
| Pan | Right-drag or switch to Pan (`P`) and left-drag | Drag with two fingers |
| Zoom | Scroll or press `+` / `-` | Pinch |
| Inspect a point | Click a point or press `I` for Inspect mode | Tap a point |
| Fit visible points | Press `F` | Tap **Fit to points** |
| Reset the camera | Press `R` | Tap **Reset view** |

Use the **Perspective** menu to switch to **Top**, **Front** or **Side**. Under **Display**, adjust point size, toggle the grid and axes, or color points by elevation, distance, signal strength or a single color. Gray points in signal mode have no signal reading.

## Open your own scan

Choose **Upload scan** or drag a file into the viewer. Each file replaces the current view. The viewer renders individual points and preserves gaps in the scan.

| Format | Expected data |
| --- | --- |
| ESP32 CSV or TXT | Pan and tilt in degrees, distance in centimetres, signal strength and a validity flag. See the example below. |
| XYZ, CSV or TXT | X, Y and Z in the first three columns, with optional fourth-column intensity. Use commas, semicolons or whitespace. |
| LAS or LAZ | XYZ and intensity. The importer applies the file's coordinate scale and offset. |
| PLY or PCD | Vertex or point positions and intensity where available. The viewer assigns its own colors. |

For ambiguous CSV or TXT files, add an `x,y,z` header or select **XYZ coordinates** in the upload dialog. Cartesian uploads assume metres with Z up. The viewer does not reproject geographic coordinates or convert feet to metres. For large map coordinates, prefer LAS, LAZ or XYZ because the PLY and PCD loaders use single-precision geometry.

**File limits** are 128 MiB and 2 million points per file. Large scans can take time to parse and may exceed available browser memory. Use a current browser with WebGL 2 for larger files.

### ESP32 and TF-Luna captures

Save the serial output as a `.csv` or `.txt` file. To try the workflow without a scanner, open [esp32-room.csv](samples/esp32-room.csv) and choose **Top**. The synthetic room contains 5,061 readings across 241 pan positions and 21 tilt levels.

```csv
# SCAN_BEGIN
pan_deg,tilt_deg,distance_cm,strength,valid
-120.000,20.00,369,787,1
-119.000,20.00,365,789,1
-118.000,20.00,362,863,1
-117.000,20.00,,,0
# SCAN_END
```

- **Partial and repeated scans.** The importer accepts interrupted captures, blank lines, repeated headers and comments starting with `#`. Scan markers separate sweeps. If the file contains several sweeps, choose one under **Scan details**.
- **Invalid readings.** Rows with `valid=0`, missing distances or nonpositive distances are excluded. **Scan details** reports invalid readings, malformed lines and duplicates. Repeated readings remain visible by default.
- **Orientation.** X points forward, positive Y follows positive commanded pan and Z points up. If the scene looks mirrored, enable **Filters → Flip pan direction**. A single tilt level produces a measured slice.
- **Accuracy.** Coordinates are approximate. The scanner uses commanded angles, and motor slip, tilt calibration and sensor offsets can affect the result.

## Filter and export

Under **Filters**, set distance limits or minimum signal strength, remove duplicates or hide range outliers. Distance is measured from the coordinate origin, which can be far from the scanner in a georeferenced file. The outlier filter excludes distances more than 1.5 interquartile ranges below the first quartile or above the third. **Reset filters** restores the full set of usable readings.

| Export option | Result |
| --- | --- |
| CSV | Visible XYZ points plus the original scanner fields for ESP32 captures or intensity for Cartesian data |
| PLY | Visible XYZ points as ASCII vertices |
| Original file | An unchanged copy of the upload or selected PCD demo |

CSV and PLY reflect the current filters and pan direction. ESP32 XYZ coordinates use metres. Raw scanner distances in CSV remain in centimetres.

## More sample files

Load these through **Upload scan**.

- [City blocks](samples/city-blocks.ply) · 100,177 synthetic points. Zoom into a street and orbit around the buildings.
- [Volcano](samples/volcano.xyz) · 63,001 synthetic points. Use elevation colors and **Top** view to see the crater.
- [Autzen aerial survey in LAZ](https://raw.githubusercontent.com/PDAL/PDAL/master/test/data/laz/autzen_trim.laz) or [LAS](https://raw.githubusercontent.com/PDAL/PDAL/master/test/data/las/autzen_trim.las) · 110,000 points from PDAL. Its projected coordinates use feet, so treat the metre labels as incorrect for this file.

## Test and build

| Command | Purpose |
| --- | --- |
| `npm test` | Check scanner parsing, filtering, exports and the bundled PCD files |
| `npm run build` | Create a self-contained `dist/index.html` with all six demos, fonts, JavaScript and the LAZ decoder |
| `npm run preview` | Serve the production build locally after building |

For static hosting, publish `dist/index.html`. The viewer needs no application backend. Once the production page loads, all six demos and local file imports work offline.
