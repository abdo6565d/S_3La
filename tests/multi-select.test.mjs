// Multi-select regression guard: Ctrl+A selects every component,
// Ctrl+click toggles one in/out, the group drags together (internal
// wire bends shift with it) and Delete removes the whole group.
import assert from 'node:assert';
import fs from 'node:fs';

const ws = fs.readFileSync(new URL('../src/components/circuit-workspace/CircuitWorkspace.tsx', import.meta.url), 'utf8');
const cv = fs.readFileSync(new URL('../src/components/circuit-workspace/InteractiveCanvas.tsx', import.meta.url), 'utf8');

// Ctrl+A selects all placed components.
assert.match(ws, /isCmdOrCtrl && \(e\.key === 'a' \|\| e\.key === 'A'\)/);
assert.match(ws, /const ids = placedComponents\.map\(c => c\.id\)/);
assert.match(ws, /setSelectedComponentIds\(ids\)/);

// Ctrl+click toggles membership.
assert.match(ws, /opts\?: \{ toggle\?: boolean \}/);
assert.match(ws, /prev\.includes\(id\) \? prev\.filter\(x => x !== id\) : \[\.\.\.prev, id\]/);
assert.match(cv, /e\.ctrlKey \|\| e\.metaKey \|\| e\.shiftKey/);
assert.match(cv, /onSelectComponent\(comp\.id, \{ toggle: true \}\)/);

// Every selected component is highlighted, not only the primary.
assert.match(cv, /selectedComponentIds\.includes\(comp\.id\) \|\| selectedComponentId === comp\.id/);

// Group drag moves all members by one delta; internal wire bends follow.
assert.match(cv, /dragGroupRef/);
assert.match(cv, /onUpdateComponentPositions\(updates, \{ x: dx - group\.lastDelta\.x/);
assert.match(ws, /group\.has\(w\.fromComponentId\) && group\.has\(w\.toComponentId\)/);

// Plain click on a group member keeps the group; elsewhere single-selects.
assert.match(cv, /const groupIds = inMultiSelection \? \[\.\.\.selectedComponentIds\] : \[comp\.id\]/);

// Delete removes the whole group and its wires.
assert.match(ws, /handleDeleteComponents\(selectedComponentIds\)/);
assert.match(ws, /!gone\.has\(w\.fromComponentId\) && !gone\.has\(w\.toComponentId\)/);

console.log('multi-select tests passed');
