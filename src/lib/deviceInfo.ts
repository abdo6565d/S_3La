// Real device capabilities for the Settings panel — never invented
// numbers. In the desktop app these come from Electron (actual CPU,
// RAM, GPU, display); on the web they come from what the browser
// genuinely exposes, and the display refresh rate is measured with
// requestAnimationFrame instead of being assumed.

export interface DeviceInfo {
  source: 'desktop' | 'web';
  cpuModel: string | null;
  cpuCores: number | null;
  totalRamGb: number | null;
  freeRamGb: number | null;
  gpu: string | null;
  displayWidth: number | null;
  displayHeight: number | null;
  refreshHz: number | null;
  hardwareAcceleration: boolean | null;
}

function measureRefreshHz(): Promise<number | null> {
  return new Promise((resolve) => {
    const deltas: number[] = [];
    let last = performance.now();
    let frames = 0;
    const step = (now: number) => {
      const d = now - last;
      last = now;
      if (d > 0 && d < 100) deltas.push(d);
      frames += 1;
      if (frames < 25) {
        requestAnimationFrame(step);
      } else if (deltas.length >= 10) {
        deltas.sort((a, b) => a - b);
        const median = deltas[Math.floor(deltas.length / 2)];
        resolve(Math.round(1000 / median));
      } else {
        resolve(null);
      }
    };
    requestAnimationFrame(step);
    setTimeout(() => resolve(deltas.length >= 10
      ? Math.round(1000 / deltas.sort((a, b) => a - b)[Math.floor(deltas.length / 2)])
      : null), 3000);
  });
}

function webGpuRenderer(): string | null {
  try {
    const canvas = document.createElement('canvas');
    const gl = (canvas.getContext('webgl') || canvas.getContext('experimental-webgl')) as WebGLRenderingContext | null;
    if (!gl) return null;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    if (!ext) return null;
    return String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '') || null;
  } catch {
    return null;
  }
}

export async function getDeviceInfo(): Promise<DeviceInfo> {
  const desktop = (window as any).steamivoraDesktop;
  const measuredHz = measureRefreshHz();
  if (desktop?.isDesktop && typeof desktop.getDeviceInfo === 'function') {
    try {
      const info = await desktop.getDeviceInfo();
      return {
        source: 'desktop',
        cpuModel: info.cpuModel ?? null,
        cpuCores: info.cpuCores ?? null,
        totalRamGb: info.totalRamGb ?? null,
        freeRamGb: info.freeRamGb ?? null,
        gpu: info.gpu ?? webGpuRenderer(),
        displayWidth: info.display?.width ?? null,
        displayHeight: info.display?.height ?? null,
        // Electron's reported frequency when available, else measured.
        refreshHz: info.display?.refreshHz ?? (await measuredHz),
        hardwareAcceleration: info.hardwareAcceleration ?? null,
      };
    } catch {
      // Fall through to the web readings below.
    }
  }
  const nav = navigator as any;
  return {
    source: 'web',
    cpuModel: null, // browsers do not expose the CPU model
    cpuCores: typeof nav.hardwareConcurrency === 'number' ? nav.hardwareConcurrency : null,
    totalRamGb: typeof nav.deviceMemory === 'number' ? nav.deviceMemory : null,
    freeRamGb: null,
    gpu: webGpuRenderer(),
    displayWidth: window.screen?.width ?? null,
    displayHeight: window.screen?.height ?? null,
    refreshHz: await measuredHz,
    hardwareAcceleration: null, // not exposed to web pages
  };
}
