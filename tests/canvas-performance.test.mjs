// Performance guards: the canvas must not repaint/re-render constantly.
// Regression: trial 1.0.5-beta.1 felt laggy from the moment it opened.
import assert from 'node:assert';
import fs from 'node:fs';
const cv = fs.readFileSync(new URL('../src/components/circuit-workspace/InteractiveCanvas.tsx', import.meta.url), 'utf8');
const main = fs.readFileSync(new URL('../electron/main.cjs', import.meta.url), 'utf8');
// Hovering must not re-render the whole canvas: cursor state only
// updates while a wire is being drawn.
assert.match(cv, /if \(activeWiringOrigin\) setCurrentCursorPos\(rawPos\)/);
// Pan/zoom layer has no transform transition (it repainted continuously).
assert.doesNotMatch(cv, /origin-top-left transition-transform/);
// No per-wire drop-shadow filter (expensive repaint every tick/pan).
assert.doesNotMatch(cv, /drop-shadow\(0 1px/);
// Wheel zoom is coalesced to one update per animation frame.
assert.match(cv, /pendingDelta \+= e\.deltaY/);
assert.match(cv, /requestAnimationFrame\(applyZoom\)/);
// Electron renderer throttling stays at the default.
assert.doesNotMatch(main, /backgroundThrottling: false/);
console.log('canvas-performance tests passed');
