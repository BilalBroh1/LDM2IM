# LDM2IM

An interactive point cloud viewer for local files. The opening Alpine Ridge dataset is a generated example. Opening another scan replaces it. There is no server-side storage or telemetry.

## Run

Use Node.js 22.12+ or 24 and npm.

```sh
git clone https://github.com/BilalBroh1/LDM2IM.git
cd LDM2IM
npm ci
npm run dev
```

Open the local URL printed by Vite, usually http://localhost:5173/. Keep the terminal open. Press Ctrl+C to stop it. For later sessions, run `npm run dev` inside the project folder.

Run `npm test` for the scanner and export tests. Run `npm run build` to produce a self-contained `dist/index.html` with embedded fonts, JavaScript and LAZ decoder. Serve that file on any static host or use `npm run preview` to test the production build. Use a current browser with WebGL 2 for large scans.

## Demos

Click **Demos** in the header or **Upload scan → Browse demos**. Choose a preview to open the corresponding point cloud. The gallery includes Alpine Ridge and the following [Point Cloud Library samples](samples/NOTICES.txt). All six work offline in the production build.

| Demo | Points | Source file |
| --- | ---: | --- |
| Wolf | 3,400 | [ism_test_wolf.pcd](samples/ism_test_wolf.pcd) |
| Horse | 3,400 | [ism_test_horse.pcd](samples/ism_test_horse.pcd) |
| Cat | 3,400 | [ism_test_cat.pcd](samples/ism_test_cat.pcd) |
| Lamppost | 1,771 | [lamppost.pcd](samples/lamppost.pcd) |
| Car 6 (two parked cars) | 10,031 | [car6.pcd](samples/car6.pcd) |

Animal demos display and export model units (u). Their physical scale is unknown. Select **Export → Original file** to save any of the five PCDs.

## Sample maps

Click **Upload scan** and choose a file in the `samples` folder. These three synthetic examples use metres for XYZ coordinates and centimetres for raw scanner distances.

| File | Points | Try |
| --- | ---: | --- |
| [ESP32 room](samples/esp32-room.csv) | 5,061 | Switch to Top view to see the room and obstacles across a 240° sweep. |
| [City blocks](samples/city-blocks.ply) | 100,177 | Orbit around the buildings, then zoom into a street. |
| [Volcano](samples/volcano.xyz) | 63,001 | Use elevation colors and Top view to see the crater. |

For a real aerial survey, try PDAL's [Autzen sample in LAZ](https://raw.githubusercontent.com/PDAL/PDAL/master/test/data/laz/autzen_trim.laz) or [the same data in LAS](https://raw.githubusercontent.com/PDAL/PDAL/master/test/data/las/autzen_trim.las). Its projected coordinates are in feet. LDM2IM assumes metres, so use it for visual inspection only.

## Import

Choose **Upload scan** or drop a file onto the viewer. Limits are 128 MiB and two million points per file. Parsing runs in browser memory, so large scans may temporarily block interaction or exceed memory on smaller devices.

- **ESP32 CSV or TXT** uses `pan_deg,tilt_deg,distance_cm,strength,valid`. Headers, blank lines, comments beginning with #, interrupted captures, and repeated headers are supported. SCAN_BEGIN and SCAN_END delimit separate sweeps. Without markers, the file is one sweep. The importer retains repeated readings by default. Rows with missing strength have no signal value. Failed rows and missing or nonpositive distances are excluded.
- **XYZ, CSV or TXT** uses X, Y and Z in the first three columns with optional fourth-column intensity. Use commas, semicolons or whitespace. An X,Y,Z header distinguishes Cartesian data from five-column scanner data. For ambiguous headerless CSV or TXT, choose XYZ coordinates in the upload dialog.
- **LAS and LAZ** use the file's coordinate scale and offset. The viewer reads XYZ and intensity. Waveform records and geospatial reprojection are outside the scope of the viewer.
- **PLY and PCD** use Three.js vertex or point loaders. These loaders use single-precision geometry, so large absolute coordinates can lose detail. Use LAS, LAZ or XYZ for precise map coordinates.

Cartesian coordinates are treated as metres with Z up. The viewer colors individual points by elevation, distance from (0,0,0), signal or a chosen color. Source RGB, triangulation and other attributes are not displayed. For georeferenced scans the coordinate origin may be far from the scanner.

## Explore and export

Drag to orbit, right-drag to pan, scroll to zoom and click to inspect a point. On touchscreens drag with one finger and pinch or pan with two. Press F to fit the visible points and R to reset the view. Use **Controls** for shortcuts.

For the ESP32 profile, X is forward, Y follows positive commanded pan and Z is up. Flip pan direction in Filters to mirror Y. The displayed geometry is approximate because angles are commanded values and offsets are uncalibrated. Distance and signal thresholds are optional. The outlier switch excludes distances outside the first and third quartiles by more than 1.5 times their difference.

Export writes the displayed, filtered XYZ coordinates in their original units, with ESP32 distances converted to metres. CSV includes the original scanner fields for ESP32 captures. The PLY export contains ASCII XYZ vertices. Choose **Original file** to save an untouched copy of the active upload.
