// A component placed on top of a breadboard must be in FRONT: clicking it
// grabs the component, not a breadboard hole through it. Regression guard
// for the hole hit-layer (z-30) sitting above component bodies (was z-10).
import assert from 'node:assert';
import fs from 'node:fs';
const cv = fs.readFileSync(new URL('../src/components/circuit-workspace/InteractiveCanvas.tsx', import.meta.url), 'utf8');
assert.match(cv, /isBreadboard\(comp\.defId\)\s*\n\s*\? \(isSelected \? "[^"]*z-\[6\]" : "z-\[5\]"\)/);
assert.match(cv, /: \(isSelected \? "[^"]*z-\[33\]" : "z-\[32\]"\)/);
assert.match(cv, /cursor-pointer z-\[35\] transition-transform group\/pin/);
assert.match(cv, /w-\[9px\] h-\[11px\] rounded-full cursor-pointer z-30/);
console.log('component-front-layer tests passed');
