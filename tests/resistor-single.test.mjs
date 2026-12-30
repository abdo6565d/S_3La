// One Resistor in the library: the 220Ω / 10kΩ catalog copies are gone,
// the single Resistor's value is editable on the canvas, and old projects
// using resistor-220 / resistor-10k migrate instead of being dropped.
import assert from 'node:assert';
import fs from 'node:fs';
import { WORKSPACE_COMPONENTS } from '../src/components/circuit-workspace/componentCatalog.ts';

const resistors = WORKSPACE_COMPONENTS.filter(c => /resistor/i.test(c.name) && c.category === 'basic');
assert.equal(resistors.length, 1, `expected one basic resistor, got ${resistors.map(r => r.id)}`);
assert.equal(resistors[0].id, 'resistor');
assert.equal(resistors[0].name, 'Resistor');
assert.ok(!WORKSPACE_COMPONENTS.some(c => c.id === 'resistor-220' || c.id === 'resistor-10k'));

const read = p => fs.readFileSync(new URL(p, import.meta.url), 'utf8');
const ws = read('../src/components/circuit-workspace/CircuitWorkspace.tsx');
assert.match(ws, /migrateLegacyResistor/);
assert.match(ws, /comps\.map\(migrateLegacyResistor\)/);
assert.match(ws, /\.map\(migrateLegacyResistor\)\s*\n\s*\.filter\(c => knownDefIds\.has\(c\.defId\)\)/);
// Legacy value is preserved through migration.
assert.match(ws, /resistanceValue: is10k \? 10 : 220/);

// Engine + renderer + value editors accept the new defId (and legacy ones).
assert.match(read('../src/lib/sim/engine.ts'), /case 'resistor':/);
assert.match(read('../src/components/circuit-workspace/ComponentSvgRenderer.tsx'), /case 'resistor':/);
assert.match(read('../src/components/circuit-workspace/QuickControlsOverlay.tsx'), /comp\.defId === 'resistor' \|\|/);
assert.match(read('../src/components/circuit-workspace/RightSidebar.tsx'), /selectedComponent\.defId === 'resistor' \|\|/);
console.log('resistor-single: all checks passed');
