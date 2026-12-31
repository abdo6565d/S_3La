// No Snap option and no canvas theme option: the canvas is always plain
// white (no dot grid), snapping stays on internally, and there is no
// Settings button/panel showing device details: the app simply uses the
// machine's real capabilities in the background.
import assert from 'node:assert';
import fs from 'node:fs';

const read = (p) => fs.readFileSync(new URL(p, import.meta.url), 'utf8');
const topBar = read('../src/components/circuit-workspace/TopNavBar.tsx');
const canvas = read('../src/components/circuit-workspace/InteractiveCanvas.tsx');
const workspace = read('../src/components/circuit-workspace/CircuitWorkspace.tsx');
const shortcuts = read('../src/components/circuit-workspace/KeyboardShortcutsModal.tsx');
const main = read('../electron/main.cjs');
const preload = read('../electron/preload.cjs');
const deviceInfo = read('../src/lib/deviceInfo.ts');

for (const src of [topBar, canvas, workspace, shortcuts]) {
  assert.doesNotMatch(src, /Snap ON|Snap OFF|Toggle Grid Snapping|Toggle Canvas Theme|White Canvas|Dark Canvas/);
}
// Plain white canvas: no dotted/grid background image.
assert.doesNotMatch(canvas, /backgroundImage:/);
// Snapping behaviour itself is preserved, always on.
assert.match(workspace, /const snapToGrid = true;/);
assert.match(workspace, /const canvasTheme = 'white' as const;/);
// No Settings button or panel, and no device details shown anywhere.
assert.doesNotMatch(workspace, /Virtual Hardware Refresh|isSettingsOpen|onOpenSettings|Circuit Workspace Settings|getDeviceInfo/);
assert.doesNotMatch(topBar, /Workspace Settings|onOpenSettings/);
assert.match(main, /steamivora:device-info/);
assert.match(main, /os\.cpus\(\)/);
assert.match(main, /displayFrequency/);
assert.match(main, /isHardwareAccelerationEnabled/);
assert.doesNotMatch(main, /disableHardwareAcceleration/);
assert.match(preload, /getDeviceInfo/);
assert.match(deviceInfo, /requestAnimationFrame/);

// Plain click on clear canvas space clears the selection (no scroll click).
assert.match(canvas, /onHudControl/);
assert.doesNotMatch(canvas, /e\.target === containerRef\.current/);
assert.match(canvas, /onSelectComponent\(null\);\s+onSelectWire\(null\);/);

// Wheel zooms toward cursor; left-drag on clear space pans.
assert.match(canvas, /addEventListener\('wheel', onWheel, \{ passive: false \}\)/);
// Wheel zoom (coalesced per animation frame for performance).
assert.match(canvas, /Math\.exp\(-deltaY/);
assert.match(workspace, /onZoomChange=\{setZoom\}/);

// Library: no Quick pills; every category chip visible (wrapping, no
// hidden horizontal scroll), including Actuators.
const library = read('../src/components/circuit-workspace/ComponentLibrarySidebar.tsx');
assert.doesNotMatch(library, /QUICK_SEARCH_PILLS|Quick:/);
assert.match(library, /flex flex-wrap items-center gap-1 pb-1/);
assert.match(library, /output: 'Actuators'/);

// Open canvas: no coordinate clamps on drag/drop/group/nudge, and no
// X/Y location readout shown for components or the cursor.
assert.doesNotMatch(canvas, /Math\.max\(gridSize|gridSize \/ 2 - s\.|Live Cursor Grid Coordinate/);
assert.doesNotMatch(workspace, /Math\.max\(10, c\.[xy] \+/);
const sidebar = read('../src/components/circuit-workspace/RightSidebar.tsx');
assert.doesNotMatch(sidebar, /selectedComponent\.[xy]\)\} px/);

console.log('white-canvas-device: ok');
