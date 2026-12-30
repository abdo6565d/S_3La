# Accessibility + Electron readiness

## What is in place
- Visible `:focus-visible` outline everywhere; `prefers-reduced-motion`
  disables decorative animation; `forced-colors` keeps focus visible.
- Buttons/inputs that only had a `title`/`placeholder` now carry the same
  text as `aria-label`; every range slider has a spoken name.
- 2D canvas: components are Tab-focusable and selectable (arrows move,
  R rotates, H/V mirror, Delete removes; hold Space to press a push
  button). Pins are Tab-focusable: Enter starts/finishes a wire.
  Collapsed sidebars are `inert` (out of the tab order). Simulation
  run/stop and selection are announced via a polite live region.
  Global shortcuts no longer steal Space/Enter/arrows from focused
  buttons, selects, or sliders.
- 3D canvas is labelled with its keyboard controls; panels are landmarks
  with headings; toggles expose `aria-pressed`/`aria-expanded`.
- Modals expose `role="dialog"` + `aria-modal` + a name.
- Contrast: filled brand-orange surfaces use a darker shade so white
  text passes ~5:1; muted text on dark panels was lifted.

## Known limits (honest)
- Breadboard holes (400–830) are pointer-only: making each a tab stop
  would trap keyboard users. Components and their pins are keyboard
  reachable; hole-level wiring still needs a pointer.
- Modals do not yet trap focus or restore it on close.
- The 3D scene itself is visual; part placement by keyboard is not
  implemented (camera/rotate/delete keys work once a part is selected).

## Electron
The same codebase ships to the web (GitHub Pages, base `/Steam-Lab/`)
and to Electron: build the desktop bundle with a relative base so it
loads from `file://`:

    VITE_BASE=./ npm run build

`dist/index.html` then references `./assets/...`. Hash share links
(`#share=...`) and `localStorage` project saving work under `file://`;
the DFPlayer example sounds resolve through `BASE_URL`, so they follow
the relative base too. Auto-update, the Steamivora name/logo, and the
animated splash are separate steps on top of this.
