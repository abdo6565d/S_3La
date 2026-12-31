// Accessibility regression checks: static guards for the a11y pass so a
// future edit cannot silently drop keyboard/screen-reader support.
import { readFileSync } from 'node:fs';
import assert from 'node:assert';
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const css = read('src/index.css');
const app = read('src/App.tsx');
const canvas = read('src/components/circuit-workspace/InteractiveCanvas.tsx');
const workspace = read('src/components/circuit-workspace/CircuitWorkspace.tsx');
const lib = read('src/components/circuit-workspace/ComponentLibrarySidebar.tsx');
const lab3d = read('src/components/LineFollower3D.tsx');
const vite = read('vite.config.ts');

assert.match(css, /:focus-visible/, 'visible keyboard focus');
assert.match(css, /prefers-reduced-motion: reduce/, 'reduced motion support');
assert.match(css, /forced-colors: active/, 'forced colors support');
assert.match(app, /aria-pressed=\{mode === m\}/, 'mode switch pressed state');
assert.match(app, /Engineering Studio/, 'engineering mode in switch');
assert.match(app, /sr-only.*STEAM Lab|Engineering Studio/, 'page heading for screen readers');
assert.match(canvas, /role="region"[\s\S]*Circuit canvas/, 'canvas region labelled');
assert.match(canvas, /tabIndex=\{0\}[\s\S]*component\$\{isSelected/, 'placed components keyboard-focusable');
assert.match(canvas, /Press Enter to \$\{activeWiringOrigin/, 'pins wireable by keyboard');
assert.match(canvas, /aria-valuenow=\{Number\(comp\.properties/, 'potentiometer slider value exposed');
assert.match(workspace, /isControl && \[' ', 'Enter'/, 'Space/Enter not stolen from focused buttons');
assert.match(workspace, /inert: true/, 'collapsed sidebars removed from tab order');
assert.match(workspace, /aria-live="polite"/, 'simulation status announced');
assert.match(lib, /Add \$\{comp\.name\} to canvas/, 'library tiles labelled as add actions');
assert.match(lab3d, /role="application" aria-label="3D scene/, '3D canvas labelled with keyboard help');
assert.match(vite, /VITE_BASE/, 'Electron relative-base build supported');
console.log('accessibility.test.mjs: all assertions passed');
