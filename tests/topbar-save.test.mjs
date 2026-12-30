// Top-bar Save must really save into Saved Projects — not just refresh
// the local draft. Regression guard for the dead Save button: the old
// handler only rewrote draft localStorage keys (which autosave already
// keeps current), so nothing ever landed in the projects library.
import assert from 'node:assert';
import fs from 'node:fs';

const ws = fs.readFileSync(
  new URL('../src/components/circuit-workspace/CircuitWorkspace.tsx', import.meta.url),
  'utf8',
);

// The top-bar handler goes through the projects store.
assert.match(ws, /const handleSave = useCallback\(async \(\) => \{/);
assert.match(ws, /projectStore\.load\(currentProjectId\)/);
assert.match(ws, /await performSave\(hasRealName \? title : existing\.name\)/);

// A brand-new unnamed project asks for its name once, then saves.
assert.match(ws, /setIsSaveNameOpen\(true\)/);
assert.match(ws, /Name your project/);
assert.match(ws, /handleConfirmSaveName/);

// performSave writes via handleSaveProject (projectStore.save) and
// confirms visibly.
assert.match(ws, /const record = await handleSaveProject\(name, false\)/);
assert.match(ws, /showShortcutFeedback\(`Saved "\$\{record\.name\}"`, 'Save'\)/);
assert.match(ws, /setSaveSuccess\(true\)/);

// Ctrl+S / Cmd+S triggers the same save.
assert.match(ws, /\(e\.metaKey \|\| e\.ctrlKey\) && \(e\.key === 's' \|\| e\.key === 'S'\)/);

// The old draft-only handler is gone.
assert.doesNotMatch(ws, /Save project explicitly/);

console.log('topbar-save tests passed');
