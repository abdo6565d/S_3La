import React, { useEffect, useRef, useState } from 'react';
import { STEAMIVORA_LOGO_DATA_URI } from './circuit-workspace/steamivoraLogo';

// In-app update card (desktop only). Replaces the old Windows dialog:
// slides in from the right in Steamivora identity, English text.
// "Later" / ✕ only hides it for now — the main process re-sends it on
// the next launch and on periodic checks until the update is installed.
// Nothing downloads or installs without the user pressing the buttons.

type UpdateEvent =
  | { type: 'available'; version: string; notes?: string }
  | { type: 'downloading'; version: string; percent: number }
  | { type: 'downloaded'; version: string }
  | { type: 'error'; message: string };

interface DesktopBridge {
  isDesktop?: boolean;
  onUpdateEvent?: (cb: (event: UpdateEvent) => void) => () => void;
  updateAction?: (action: 'download' | 'install' | 'dismiss') => void;
  updateReady?: () => void;
}

const bridge = (): DesktopBridge | undefined =>
  typeof window !== 'undefined'
    ? (window as unknown as { steamivoraDesktop?: DesktopBridge }).steamivoraDesktop
    : undefined;

export default function UpdateNotification() {
  const [event, setEvent] = useState<UpdateEvent | null>(null);
  const [visible, setVisible] = useState(false);
  const hideTimer = useRef<number | undefined>(undefined);

  useEffect(() => {
    const desktop = bridge();
    if (!desktop?.isDesktop || typeof desktop.onUpdateEvent !== 'function') return;
    const off = desktop.onUpdateEvent((next) => {
      setEvent(next);
      // Slide in from the right on the next frame.
      requestAnimationFrame(() => requestAnimationFrame(() => setVisible(true)));
    });
    desktop.updateReady?.();
    return off;
  }, []);

  if (!event) return null;

  const dismiss = () => {
    setVisible(false);
    bridge()?.updateAction?.('dismiss');
    window.clearTimeout(hideTimer.current);
    hideTimer.current = window.setTimeout(() => setEvent(null), 450);
  };

  const version = 'version' in event ? event.version : '';
  const downloading = event.type === 'downloading';
  const downloaded = event.type === 'downloaded';
  const percent = downloading ? Math.max(0, Math.min(100, Math.round(event.percent))) : 0;

  return (
    <div
      role="alertdialog"
      aria-label="Steamivora update"
      className="fixed bottom-6 right-6 z-[10000] w-[min(560px,calc(100vw-3rem))] rounded-3xl border border-orange-400/70 bg-[#071233] p-7 text-white shadow-[0_0_45px_rgba(255,106,0,0.35)] transition-all duration-500 ease-out"
      style={{
        transform: visible ? 'translateX(0)' : 'translateX(calc(100% + 3rem))',
        opacity: visible ? 1 : 0,
      }}
    >
      <button
        type="button"
        aria-label="Dismiss update notification"
        onClick={dismiss}
        className="absolute right-4 top-3 text-xl leading-none text-sky-300 transition-colors hover:text-white"
      >
        ✕
      </button>

      <div className="flex items-center gap-5 pr-6">
        <img src={STEAMIVORA_LOGO_DATA_URI} alt="Steamivora" className="w-36 shrink-0 select-none" draggable={false} />
        <div>
          <h2 className="text-[26px] font-extrabold leading-tight">
            {downloaded ? 'Your update is ready!' : 'A new update is available!'}
          </h2>
          {version && (
            <span className="mt-2 inline-block rounded-full border border-orange-400/80 bg-orange-500/15 px-3 py-0.5 text-sm font-bold text-orange-300">
              Steamivora v{version}
            </span>
          )}
        </div>
      </div>

      {event.type === 'available' && event.notes && (
        <p className="mt-5 text-[17px] leading-relaxed text-slate-200">
          What&apos;s new: {event.notes}
        </p>
      )}
      {downloaded && (
        <p className="mt-5 text-[17px] leading-relaxed text-slate-200">
          Restart Steamivora to finish updating. It installs silently in the
          background, in the same folder, and reopens by itself.
        </p>
      )}
      {event.type === 'error' && (
        <p className="mt-5 text-[17px] leading-relaxed text-red-300">
          The update could not be downloaded. Please check your connection and try again later.
        </p>
      )}

      {downloading ? (
        <div className="mt-6">
          <div className="h-3 overflow-hidden rounded-full bg-slate-700/70">
            <div
              className="h-full rounded-full bg-gradient-to-r from-orange-600 to-orange-400 transition-all duration-300"
              style={{ width: `${percent}%` }}
            />
          </div>
          <p className="mt-2 text-sm font-semibold text-orange-300">Downloading update… {percent}%</p>
        </div>
      ) : (
        <div className="mt-6 flex gap-3">
          {event.type !== 'error' && (
            <button
              type="button"
              onClick={() => bridge()?.updateAction?.(downloaded ? 'install' : 'download')}
              className="flex-[1.4] rounded-2xl bg-gradient-to-b from-orange-400 to-orange-600 px-6 py-3.5 text-lg font-extrabold text-white shadow-[0_6px_24px_rgba(255,106,0,0.45)] transition-transform hover:scale-[1.02] active:scale-[0.99]"
            >
              {downloaded ? 'Restart & update' : 'Update now'}
            </button>
          )}
          <button
            type="button"
            onClick={dismiss}
            className="flex-1 rounded-2xl border border-slate-500/70 bg-slate-800/40 px-6 py-3.5 text-lg font-bold text-slate-100 transition-colors hover:bg-slate-700/50"
          >
            Later
          </button>
        </div>
      )}

      <p className="mt-4 text-center text-sm text-sky-300/90">
        Installs silently in the background — your projects stay safe.
      </p>
    </div>
  );
}
