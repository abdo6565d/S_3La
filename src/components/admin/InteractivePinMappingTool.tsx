import React, { useState, useRef, useEffect, useCallback } from 'react';
import { 
  Plus, Trash2, Move, ZoomIn, ZoomOut, RotateCcw, Crosshair,
  Check, X, AlertCircle, ChevronRight, Layers, Sliders, ArrowUp, ArrowDown, ArrowLeft, ArrowRight,
  Maximize2, AlignCenterHorizontal, AlignCenterVertical
} from 'lucide-react';
import { AdminComponentPin, AdminPinType } from '../../types/adminComponent';
import { cn } from '../../lib/utils';

interface InteractivePinMappingToolProps {
  imageUrl: string;
  pins: AdminComponentPin[];
  onChangePins: (pins: AdminComponentPin[]) => void;
  componentWidth: number;
  componentHeight: number;
}

const PIN_TYPE_CONFIG: Record<AdminPinType, { label: string; bg: string; border: string; text: string; dot: string }> = {
  power: {
    label: 'Power (VCC / Supply)',
    bg: 'bg-red-500/15',
    border: 'border-red-500',
    text: 'text-red-400',
    dot: 'bg-red-500 ring-red-400/30'
  },
  ground: {
    label: 'Ground (GND / 0V)',
    bg: 'bg-slate-800/80',
    border: 'border-slate-500',
    text: 'text-slate-300',
    dot: 'bg-slate-900 border-2 border-slate-400 ring-slate-400/30'
  },
  digital_in: {
    label: 'Digital Input',
    bg: 'bg-sky-500/15',
    border: 'border-sky-500',
    text: 'text-sky-400',
    dot: 'bg-sky-400 ring-sky-400/30'
  },
  digital_out: {
    label: 'Digital Output',
    bg: 'bg-indigo-500/15',
    border: 'border-indigo-500',
    text: 'text-indigo-400',
    dot: 'bg-indigo-500 ring-indigo-400/30'
  },
  analog_in: {
    label: 'Analog Input (ADC)',
    bg: 'bg-emerald-500/15',
    border: 'border-emerald-500',
    text: 'text-emerald-400',
    dot: 'bg-emerald-400 ring-emerald-400/30'
  },
  communication: {
    label: 'Communication (I2C/SPI/UART)',
    bg: 'bg-purple-500/15',
    border: 'border-purple-500',
    text: 'text-purple-400',
    dot: 'bg-purple-500 ring-purple-400/30'
  }
};

const COMMON_PIN_NAME_PRESETS = [
  { name: 'VCC', type: 'power' as AdminPinType },
  { name: 'GND', type: 'ground' as AdminPinType },
  { name: 'TRIG', type: 'digital_out' as AdminPinType },
  { name: 'ECHO', type: 'digital_in' as AdminPinType },
  { name: 'SDA', type: 'communication' as AdminPinType },
  { name: 'SCL', type: 'communication' as AdminPinType },
  { name: 'TX', type: 'communication' as AdminPinType },
  { name: 'RX', type: 'communication' as AdminPinType },
  { name: 'PWM', type: 'digital_in' as AdminPinType },
  { name: 'DAT', type: 'digital_out' as AdminPinType },
  { name: 'OUT', type: 'digital_out' as AdminPinType },
  { name: 'IN', type: 'digital_in' as AdminPinType },
  { name: 'A0', type: 'analog_in' as AdminPinType },
  { name: 'D1', type: 'digital_in' as AdminPinType }
];

export const InteractivePinMappingTool: React.FC<InteractivePinMappingToolProps> = ({
  imageUrl,
  pins,
  onChangePins,
  componentWidth,
  componentHeight
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const imageRef = useRef<HTMLImageElement>(null);

  const [selectedPinId, setSelectedPinId] = useState<string | null>(null);
  const [hoveredPinId, setHoveredPinId] = useState<string | null>(null);
  const [isDraggingPin, setIsDraggingPin] = useState(false);
  const [zoomLevel, setZoomLevel] = useState<number>(1.25);
  const [snapTo5Percent, setSnapTo5Percent] = useState<boolean>(false);
  const [mouseCoords, setMouseCoords] = useState<{ xPercent: number; yPercent: number } | null>(null);

  // Currently selected pin object
  const selectedPin = pins.find(p => p.id === selectedPinId) || null;

  // Calculate percentage from mouse event relative to the rendered image container
  const getRelativePercentages = useCallback((e: React.MouseEvent | MouseEvent) => {
    if (!imageRef.current) return null;
    const rect = imageRef.current.getBoundingClientRect();
    const clientX = e.clientX;
    const clientY = e.clientY;

    let x = ((clientX - rect.left) / rect.width) * 100;
    let y = ((clientY - rect.top) / rect.height) * 100;

    // Clamp 0 to 100
    x = Math.max(0, Math.min(100, x));
    y = Math.max(0, Math.min(100, y));

    if (snapTo5Percent) {
      x = Math.round(x / 5) * 5;
      y = Math.round(y / 5) * 5;
    } else {
      x = Math.round(x * 10) / 10;
      y = Math.round(y * 10) / 10;
    }

    return { xPercent: x, yPercent: y };
  }, [snapTo5Percent]);

  // Track mouse movements over image
  const handleMouseMoveOverImage = (e: React.MouseEvent) => {
    const coords = getRelativePercentages(e);
    if (coords) {
      setMouseCoords(coords);
    }
  };

  const handleMouseLeaveImage = () => {
    if (!isDraggingPin) {
      setMouseCoords(null);
    }
  };

  // Click on image to drop a new pin
  const handleImageClick = (e: React.MouseEvent) => {
    if (isDraggingPin) return;
    const coords = getRelativePercentages(e);
    if (!coords) return;

    // Auto-suggest next name
    const pinIndex = pins.length + 1;
    let suggestedName = `PIN_${pinIndex}`;
    let suggestedType: AdminPinType = 'digital_in';

    if (pins.length === 0) {
      suggestedName = 'VCC';
      suggestedType = 'power';
    } else if (pins.length === 1 && pins[0].name === 'VCC') {
      suggestedName = 'GND';
      suggestedType = 'ground';
    }

    const newPin: AdminComponentPin = {
      id: `pin-${Date.now().toString(36)}-${Math.random().toString(36).substring(2, 6)}`,
      name: suggestedName,
      label: suggestedName,
      type: suggestedType,
      x_percent: coords.xPercent,
      y_percent: coords.yPercent,
      description: `Terminal ${suggestedName}`
    };

    const updated = [...pins, newPin];
    onChangePins(updated);
    setSelectedPinId(newPin.id);
  };

  // Dragging pin logic
  const handlePinMouseDown = (e: React.MouseEvent, pinId: string) => {
    e.stopPropagation();
    setSelectedPinId(pinId);
    setIsDraggingPin(true);

    const handleWindowMouseMove = (moveEvent: MouseEvent) => {
      const coords = getRelativePercentages(moveEvent);
      if (!coords) return;

      onChangePins(
        pins.map(p => p.id === pinId ? { ...p, x_percent: coords.xPercent, y_percent: coords.yPercent } : p)
      );
    };

    const handleWindowMouseUp = () => {
      setIsDraggingPin(false);
      window.removeEventListener('mousemove', handleWindowMouseMove);
      window.removeEventListener('mouseup', handleWindowMouseUp);
    };

    window.addEventListener('mousemove', handleWindowMouseMove);
    window.addEventListener('mouseup', handleWindowMouseUp);
  };

  // Update selected pin fields
  const handleUpdateSelectedPin = (field: keyof AdminComponentPin, value: any) => {
    if (!selectedPinId) return;
    onChangePins(
      pins.map(p => {
        if (p.id !== selectedPinId) return p;
        const updated = { ...p, [field]: value };
        if (field === 'name' && !p.label) {
          updated.label = value;
        }
        return updated;
      })
    );
  };

  // Nudge selected pin position
  const handleNudgePin = (dx: number, dy: number) => {
    if (!selectedPin) return;
    const nextX = Math.max(0, Math.min(100, Math.round((selectedPin.x_percent + dx) * 10) / 10));
    const nextY = Math.max(0, Math.min(100, Math.round((selectedPin.y_percent + dy) * 10) / 10));
    handleUpdateSelectedPin('x_percent', nextX);
    handleUpdateSelectedPin('y_percent', nextY);
  };

  // Delete selected pin
  const handleDeletePin = (pinId: string) => {
    const updated = pins.filter(p => p.id !== pinId);
    onChangePins(updated);
    if (selectedPinId === pinId) {
      setSelectedPinId(updated[0]?.id || null);
    }
  };

  // Quick alignment tools
  const handleAlignPins = (edge: 'top' | 'bottom' | 'distribute-h') => {
    if (pins.length === 0) return;

    if (edge === 'bottom') {
      onChangePins(pins.map(p => ({ ...p, y_percent: 88 })));
    } else if (edge === 'top') {
      onChangePins(pins.map(p => ({ ...p, y_percent: 12 })));
    } else if (edge === 'distribute-h' && pins.length > 1) {
      const step = 80 / (pins.length - 1);
      const updated = [...pins].sort((a, b) => a.x_percent - b.x_percent).map((p, idx) => ({
        ...p,
        x_percent: Math.round((10 + idx * step) * 10) / 10
      }));
      onChangePins(updated);
    }
  };

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden flex flex-col shadow-xl">
      {/* Toolbar Header */}
      <div className="p-3 border-b border-slate-800 bg-slate-950/70 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-2">
          <div className="w-6 h-6 rounded bg-sky-500/20 text-sky-400 flex items-center justify-center font-bold">
            <Crosshair className="w-3.5 h-3.5" />
          </div>
          <div>
            <h4 className="font-bold text-slate-100 flex items-center gap-2">
              Visual Pin Placement Editor
              <span className="px-2 py-0.5 rounded-full text-[10px] bg-slate-800 text-sky-400 border border-slate-700 font-mono">
                {pins.length} Terminals
              </span>
            </h4>
            <p className="text-[11px] text-slate-400">
              Click anywhere on the component image below to place a connection terminal dot.
            </p>
          </div>
        </div>

        {/* Viewport Zoom & Align Controls */}
        <div className="flex items-center gap-2">
          <div className="flex items-center bg-slate-900 rounded-lg border border-slate-800 p-0.5">
            <button
              type="button"
              onClick={() => setZoomLevel(prev => Math.max(0.75, Math.round((prev - 0.25) * 100) / 100))}
              className="p-1 hover:bg-slate-800 text-slate-400 hover:text-white rounded"
              title="Zoom Out"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <span className="px-2 font-mono text-[10px] text-slate-300">
              {Math.round(zoomLevel * 100)}%
            </span>
            <button
              type="button"
              onClick={() => setZoomLevel(prev => Math.min(2.5, Math.round((prev + 0.25) * 100) / 100))}
              className="p-1 hover:bg-slate-800 text-slate-400 hover:text-white rounded"
              title="Zoom In"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setZoomLevel(1.25)}
              className="p-1 hover:bg-slate-800 text-slate-400 hover:text-white rounded"
              title="Reset Zoom"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Snap toggle */}
          <button
            type="button"
            onClick={() => setSnapTo5Percent(!snapTo5Percent)}
            className={cn(
              "px-2.5 py-1 rounded-lg border text-[11px] font-medium transition-colors flex items-center gap-1",
              snapTo5Percent 
                ? "bg-sky-500/20 border-sky-500 text-sky-300 font-bold" 
                : "bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200"
            )}
            title="Snap pin coordinates to nearest 5%"
          >
            Snap 5%
          </button>

          {/* Quick Header Alignment buttons */}
          <div className="hidden sm:flex items-center gap-1">
            <button
              type="button"
              onClick={() => handleAlignPins('bottom')}
              className="px-2 py-1 rounded bg-slate-900 hover:bg-slate-800 text-slate-400 hover:text-slate-200 border border-slate-800 text-[10px]"
              title="Align all pins to bottom header (Y: 88%)"
            >
              Align Bottom
            </button>
            <button
              type="button"
              onClick={() => handleAlignPins('top')}
              className="px-2 py-1 rounded bg-slate-900 hover:bg-slate-800 text-slate-400 hover:text-slate-200 border border-slate-800 text-[10px]"
              title="Align all pins to top header (Y: 12%)"
            >
              Align Top
            </button>
            {pins.length > 2 && (
              <button
                type="button"
                onClick={() => handleAlignPins('distribute-h')}
                className="px-2 py-1 rounded bg-slate-900 hover:bg-slate-800 text-slate-400 hover:text-slate-200 border border-slate-800 text-[10px]"
                title="Space pins evenly across width"
              >
                Distribute
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Main Canvas & Configuration Split Body */}
      <div className="grid grid-cols-1 lg:grid-cols-12 min-h-[380px]">
        {/* Left / Center: Interactive Pin Dropping Canvas (7 cols) */}
        <div 
          ref={containerRef}
          className="lg:col-span-7 bg-slate-950/90 relative flex items-center justify-center p-6 overflow-hidden select-none border-b lg:border-b-0 lg:border-r border-slate-800"
          style={{
            backgroundImage: `radial-gradient(#1e293b 1px, transparent 1px), radial-gradient(#0f172a 1px, #020617 1px)`,
            backgroundSize: '20px 20px',
            backgroundPosition: '0 0, 10px 10px'
          }}
        >
          {/* Coordinate HUD in Top Left */}
          <div className="absolute top-3 left-3 flex items-center gap-2 bg-slate-900/90 backdrop-blur px-2.5 py-1 rounded-md border border-slate-800 font-mono text-[10px] text-slate-400 z-30 pointer-events-none">
            <span className="text-sky-400 font-bold">CROSSHAIR:</span>
            {mouseCoords ? (
              <span>X: {mouseCoords.xPercent}% | Y: {mouseCoords.yPercent}%</span>
            ) : (
              <span className="text-slate-500">Hover canvas to target</span>
            )}
          </div>

          {/* Interactive Scaled Canvas Container */}
          <div 
            className="relative cursor-crosshair transition-transform duration-100"
            style={{
              transform: `scale(${zoomLevel})`
            }}
            onMouseMove={handleMouseMoveOverImage}
            onMouseLeave={handleMouseLeaveImage}
            onClick={handleImageClick}
          >
            {/* Component Image Target */}
            <div 
              className="relative p-2 rounded-xl bg-slate-900/40 border border-slate-800/80 shadow-2xl flex items-center justify-center overflow-visible"
              style={{
                width: componentWidth,
                height: componentHeight
              }}
            >
              {imageUrl ? (
                <img
                  ref={imageRef}
                  src={imageUrl}
                  alt="Component Base"
                  className="w-full h-full object-contain filter drop-shadow-md pointer-events-none select-none"
                  draggable={false}
                />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center text-slate-500 border-2 border-dashed border-slate-700 rounded-lg p-4 text-center">
                  <AlertCircle className="w-6 h-6 mb-1 text-amber-400" />
                  <span className="text-xs">No image uploaded yet</span>
                </div>
              )}

              {/* Render Placed Pin Dots */}
              {pins.map((pin, idx) => {
                const isSelected = selectedPinId === pin.id;
                const isHovered = hoveredPinId === pin.id;
                const pinConfig = PIN_TYPE_CONFIG[pin.type] || PIN_TYPE_CONFIG.digital_in;

                return (
                  <div
                    key={pin.id}
                    onMouseDown={(e) => handlePinMouseDown(e, pin.id)}
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedPinId(pin.id);
                    }}
                    onMouseEnter={() => setHoveredPinId(pin.id)}
                    onMouseLeave={() => setHoveredPinId(null)}
                    className={cn(
                      "absolute -translate-x-1/2 -translate-y-1/2 rounded-full cursor-grab active:cursor-grabbing transition-transform z-20 group",
                      pinConfig.dot,
                      isSelected ? "w-6 h-6 ring-4 scale-125 z-30 shadow-lg animate-pulse" :
                      isHovered ? "w-5 h-5 ring-2 scale-110 z-25" : "w-4 h-4 shadow-md"
                    )}
                    style={{
                      left: `${pin.x_percent}%`,
                      top: `${pin.y_percent}%`
                    }}
                    title={`${pin.name} (${pin.type.toUpperCase()}) - Drag to reposition or click to edit`}
                  >
                    {/* Inner gold terminal socket hole */}
                    <div className="w-1.5 h-1.5 rounded-full bg-amber-300 absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none" />

                    {/* Pin Label Flag */}
                    <div className={cn(
                      "absolute whitespace-nowrap px-1.5 py-0.5 rounded text-[9px] font-mono font-bold shadow-md pointer-events-none border",
                      isSelected ? "bg-sky-500 text-white border-sky-400 -bottom-6 left-1/2 -translate-x-1/2 z-40" :
                      "bg-slate-900/90 text-slate-200 border-slate-700 -bottom-5 left-1/2 -translate-x-1/2 group-hover:block"
                    )}>
                      {pin.name}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right: Selected Pin Configuration Popover & Pin Table (5 cols) */}
        <div className="lg:col-span-5 bg-slate-900/80 p-4 flex flex-col justify-between">
          <div className="space-y-4">
            {selectedPin ? (
              <div className="bg-slate-950 rounded-xl p-3.5 border border-slate-800 space-y-3">
                <div className="flex items-center justify-between border-b border-slate-800/80 pb-2">
                  <div className="flex items-center gap-2">
                    <div className={cn("w-3 h-3 rounded-full", PIN_TYPE_CONFIG[selectedPin.type]?.dot || 'bg-sky-400')} />
                    <h5 className="font-bold text-xs text-white">Configure Pin: {selectedPin.name}</h5>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeletePin(selectedPin.id)}
                    className="p-1 rounded hover:bg-rose-500/20 text-rose-400 text-[11px] flex items-center gap-1 transition-colors"
                    title="Delete Pin"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete</span>
                  </button>
                </div>

                {/* Pin Name with Quick Chips */}
                <div>
                  <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                    Pin Identifier / Terminal Name
                  </label>
                  <input
                    type="text"
                    value={selectedPin.name}
                    onChange={(e) => handleUpdateSelectedPin('name', e.target.value.toUpperCase())}
                    placeholder="e.g. VCC, GND, SDA, SCL, D1"
                    className="w-full bg-slate-900 border border-slate-800 focus:border-sky-500 focus:ring-1 focus:ring-sky-500 rounded-lg px-2.5 py-1.5 text-xs text-white font-mono uppercase font-bold"
                  />
                  {/* Quick-select chips */}
                  <div className="flex flex-wrap gap-1 mt-1.5">
                    {COMMON_PIN_NAME_PRESETS.slice(0, 8).map(preset => (
                      <button
                        key={preset.name}
                        type="button"
                        onClick={() => {
                          handleUpdateSelectedPin('name', preset.name);
                          handleUpdateSelectedPin('type', preset.type);
                        }}
                        className="px-1.5 py-0.5 rounded text-[9px] font-mono bg-slate-900 hover:bg-slate-800 text-slate-300 border border-slate-800 hover:border-slate-700 transition-colors"
                      >
                        {preset.name}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Pin Type Selector */}
                <div>
                  <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                    Pin Functional Type
                  </label>
                  <select
                    value={selectedPin.type}
                    onChange={(e) => handleUpdateSelectedPin('type', e.target.value as AdminPinType)}
                    className="w-full bg-slate-900 border border-slate-800 focus:border-sky-500 rounded-lg px-2.5 py-1.5 text-xs text-white"
                  >
                    <option value="power">Power Supply (VCC / +3.3V / +5V)</option>
                    <option value="ground">Common Ground (GND / 0V)</option>
                    <option value="digital_in">Digital Input (Active Read)</option>
                    <option value="digital_out">Digital Output (Active Drive)</option>
                    <option value="analog_in">Analog Input (ADC Voltage Read)</option>
                    <option value="communication">Communication Bus (I2C / SPI / UART)</option>
                  </select>
                </div>

                {/* Relative Coordinate Nudge Controls */}
                <div>
                  <div className="flex items-center justify-between mb-1 text-[11px] text-slate-300 font-semibold">
                    <span>Coordinates (Relative Image Offsets)</span>
                    <span className="font-mono text-sky-400">
                      X: {selectedPin.x_percent}% | Y: {selectedPin.y_percent}%
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div>
                      <span className="text-[10px] text-slate-400 block mb-0.5">X Axis (0-100%):</span>
                      <input
                        type="number"
                        min="0"
                        max="100"
                        step="0.5"
                        value={selectedPin.x_percent}
                        onChange={(e) => handleUpdateSelectedPin('x_percent', parseFloat(e.target.value) || 0)}
                        className="w-full bg-slate-900 border border-slate-800 rounded px-2 py-1 font-mono text-xs text-white"
                      />
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 block mb-0.5">Y Axis (0-100%):</span>
                      <input
                        type="number"
                        min="0"
                        max="100"
                        step="0.5"
                        value={selectedPin.y_percent}
                        onChange={(e) => handleUpdateSelectedPin('y_percent', parseFloat(e.target.value) || 0)}
                        className="w-full bg-slate-900 border border-slate-800 rounded px-2 py-1 font-mono text-xs text-white"
                      />
                    </div>
                  </div>

                  {/* Micro-Nudge Directional Pad */}
                  <div className="flex items-center justify-center gap-1 mt-2">
                    <button
                      type="button"
                      onClick={() => handleNudgePin(-1, 0)}
                      className="p-1 rounded bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-400 hover:text-white"
                      title="Nudge Left 1%"
                    >
                      <ArrowLeft className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleNudgePin(0, -1)}
                      className="p-1 rounded bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-400 hover:text-white"
                      title="Nudge Up 1%"
                    >
                      <ArrowUp className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleNudgePin(0, 1)}
                      className="p-1 rounded bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-400 hover:text-white"
                      title="Nudge Down 1%"
                    >
                      <ArrowDown className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleNudgePin(1, 0)}
                      className="p-1 rounded bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-400 hover:text-white"
                      title="Nudge Right 1%"
                    >
                      <ArrowRight className="w-3 h-3" />
                    </button>
                  </div>
                </div>

                {/* Optional protocol role */}
                {selectedPin.type === 'communication' && (
                  <div>
                    <label className="block text-[10px] font-semibold text-purple-400 mb-1">
                      Protocol Signal Role (e.g. SDA, SCL, MOSI, TX)
                    </label>
                    <input
                      type="text"
                      value={selectedPin.protocolRole || ''}
                      onChange={(e) => handleUpdateSelectedPin('protocolRole', e.target.value)}
                      placeholder="e.g. I2C SDA (Data Line)"
                      className="w-full bg-slate-900 border border-slate-800 rounded px-2.5 py-1 text-xs text-white"
                    />
                  </div>
                )}
              </div>
            ) : (
              <div className="bg-slate-950/60 rounded-xl p-4 border border-slate-800 text-center">
                <Crosshair className="w-6 h-6 mx-auto mb-2 text-sky-400 opacity-60" />
                <h5 className="font-semibold text-xs text-slate-300">No Terminal Selected</h5>
                <p className="text-[11px] text-slate-500 mt-1">
                  Click on any terminal dot on the canvas or click on the component image to drop a new pin.
                </p>
              </div>
            )}

            {/* Placed Pins Compact Summary Table */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-bold text-slate-300">Placed Terminals List</span>
                <span className="text-[10px] text-slate-500 font-mono">{pins.length} Total</span>
              </div>

              <div className="max-h-[140px] overflow-y-auto space-y-1 pr-1 custom-scrollbar">
                {pins.map((pin, i) => {
                  const isSelected = selectedPinId === pin.id;
                  const cfg = PIN_TYPE_CONFIG[pin.type] || PIN_TYPE_CONFIG.digital_in;

                  return (
                    <div
                      key={pin.id}
                      onClick={() => setSelectedPinId(pin.id)}
                      className={cn(
                        "flex items-center justify-between p-1.5 rounded-lg text-xs cursor-pointer border transition-colors",
                        isSelected 
                          ? "bg-sky-950/40 border-sky-500/60 text-white" 
                          : "bg-slate-950/40 border-slate-800 text-slate-400 hover:bg-slate-800/40 hover:text-slate-200"
                      )}
                    >
                      <div className="flex items-center gap-2">
                        <span className="w-4 text-[10px] font-mono text-slate-500">{i + 1}</span>
                        <span className={cn("w-2 h-2 rounded-full", cfg.dot)} />
                        <span className="font-mono font-bold text-slate-200">{pin.name}</span>
                        <span className={cn("text-[9px] px-1.5 py-0.2 rounded border font-sans", cfg.bg, cfg.border, cfg.text)}>
                          {pin.type}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-[9px] text-slate-500">
                          ({pin.x_percent}%, {pin.y_percent}%)
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDeletePin(pin.id);
                          }}
                          className="text-slate-500 hover:text-rose-400 p-0.5"
                          title="Delete pin"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
