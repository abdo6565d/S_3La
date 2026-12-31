// Wires must always render IN FRONT of every component body (no
// exceptions) so they stay clearly visible, while pins (z-[35]) and
// selected-component panels (z-40) remain above the wires, and the
// wire hit area stays narrow so it never steals component clicks.
import assert from 'node:assert';
import fs from 'node:fs';
const cv = fs.readFileSync(new URL('../src/components/circuit-workspace/InteractiveCanvas.tsx', import.meta.url), 'utf8');
// Component bodies: z-[32], selected z-[33]; breadboard behind at z-[5]/z-[6].
assert.match(cv, /: \(isSelected \? "[^"]*z-\[33\]" : "z-\[32\]"\)/);
// Wire layer above every component body.
assert.match(cv, /overflow-visible z-\[34\]">/);
assert.doesNotMatch(cv, /overflow-visible z-25">/);
// Pins and panels still above the wires.
assert.match(cv, /cursor-pointer z-\[35\] transition-transform group\/pin/);
assert.match(cv, /key=\{`panel-\$\{comp\.id\}`\} className="absolute z-40/);
// Narrow wire hit area hugging the wire itself.
assert.match(cv, /stroke="transparent"\s*\n\s*strokeWidth="10"/);
console.log('wires-front-layer tests passed');
