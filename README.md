# STEAM Lab

A high-tech lab tool for STEAM students and instructors to reduce bottlenecking with visual debugging, real-world context, and activity generation.

**Live site (GitHub Pages): https://abdo6565d.github.io/Steam-Lab/**

## Features
- **Custom Builder**: Design and debug your STEAM projects.
- **Context Engine**: Get real-world context and AI-powered insights.
- **Level-Up**: Generate activities and challenges to enhance learning.
- **Saved Projects**: Manage and reload your previous lab work.

## How it runs
STEAM Lab is a **fully static** Vite + React site. There is no server and
no external deployment platform: every push to `main` is built and
published to GitHub Pages by the workflow in
`.github/workflows/static.yml`, so code, build logs, and the live site
are all visible on GitHub.

- AI features (Context Engine / Level-Up in AI mode) call Gemini
  directly from the browser using **your own** Gemini API key, which
  you enter once and which is stored only in your browser
  (`localStorage`). Without a key, the built-in self-processing engine
  is used instead. Never commit an API key to this repository.
- Project share links are self-contained: the whole project is encoded
  in the link itself. Old server short links no longer resolve.

## Getting Started
1. Install dependencies: `npm install`
2. Run in development: `npm run dev`
3. Build the static site: `npm run build` (output in `dist/`)

## Documentation
- [Deployment Guide](docs/deployment.md)

## Circuit simulation (Custom STEAM Builder)

The builder runs one consistent simulation model — code, wires, and
components share the same state:

- `src/lib/sim/mna.ts` — DC electrical solver (Modified Nodal Analysis):
  real nets, node voltages, and branch currents. Voltage dividers,
  pull-up/pull-down resistors, parallel branches, and short circuits
  behave like the real circuit.
- `src/lib/sim/arduino.ts` — Arduino sketch interpreter: `setup()` runs
  once, `loop()` runs continuously with preserved variables and virtual
  time, so `delay()`, `millis()`, counters, and state machines work.
  `pinMode` (INPUT / OUTPUT / INPUT_PULLUP), `digitalRead/Write`,
  `analogRead/Write`, `pulseIn`, `tone`, Serial, Servo, DHT, DS18B20,
  and LCD I2C are supported.
- `src/lib/sim/engine.ts` — component models conditioned on actual
  wiring and power. Disconnecting a wire or removing power changes the
  result; an unwired servo/motor/LED does not respond to code.

Programming works two ways on the **same runtime**: write Arduino C++
as text, or use the Tinkercad-style block editor (Input / Output /
Control / Math / Variables), which generates standard Arduino C++.
Switching modes never silently overwrites hand-written text.

Run the reference tests (blink, button pull-up/pull-down, divider, LDR,
servo, motor, ultrasonic, DHT11, LCD, relay, PIR, potentiometer,
breadboard, short circuit, ESP32, avometer, blocks codegen):

```sh
npm test
```

Known limits: DC steady-state only (no capacitor/inductor transients),
educational component models (not SPICE), and an Arduino C++ subset
(no classes/templates; arrays and functions are supported).

PIR HC-SR501 has board SENS range (3-7 m), TIME hold, person distance/motion; piezo buzzer sounds via Web Audio at the tone/PWM frequency with mute/volume. Custom components were removed.

3D Lab: build with every 2D component as a 3D solid on the ground, table, house walls and the car chassis.
