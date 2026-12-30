import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { 
  Trash2, RotateCw, FlipHorizontal2, FlipVertical2, Palette, X, Sparkles, Check, Move, AlertTriangle,
  Grid, Crosshair, CornerDownRight, Spline, SlidersHorizontal, Compass, Magnet,
  Sun, Moon, PanelLeft, PanelRight, Maximize2, Minimize2, Plus
} from 'lucide-react';
import { cn } from '../../lib/utils';
import { 
  PlacedComponent, 
  CircuitWire, 
  ComponentDefinition, 
  ComponentPin,
  WIRE_COLOR_PRESETS,
  WireColorOption
} from '../../types/circuitWorkspace';
import { ComponentSvgRenderer } from './ComponentSvgRenderer';
import { InteractiveSensorControlWidget } from './InteractiveSensorControlWidget';
import { QuickControlsOverlay } from './QuickControlsOverlay';
import { transformLocalPoint, componentCssTransform } from '../../lib/componentTransform.ts';
import { snapOffset } from '../../lib/breadboardSnap.ts';
import { isBreadboard } from '../../lib/breadboard.ts';

interface InteractiveCanvasProps {
  components: PlacedComponent[];
  wires: CircuitWire[];
  definitionsMap: Record<string, ComponentDefinition>;
  selectedComponentId: string | null;
  selectedComponentIds?: string[];
  selectedWireId: string | null;
  onSelectComponent: (id: string | null, opts?: { toggle?: boolean }) => void;
  onSelectWire: (id: string | null) => void;
  onUpdateComponentPosition: (id: string, x: number, y: number) => void;
  onUpdateComponentPositions?: (updates: { id: string; x: number; y: number }[], waypointDelta: { x: number; y: number }, groupIds: string[]) => void;
  onDeleteComponent: (id: string) => void;
  onRotateComponent: (id: string) => void;
  onMirrorComponent?: (id: string, axis: 'x' | 'y') => void;
  onAddWire: (fromComp: string, fromPin: string, toComp: string, toPin: string, color?: string, routingStyle?: 'curved' | 'orthogonal', waypoints?: { x: number; y: number }[]) => void;
  onUpdateWireColor: (wireId: string, color: string) => void;
  onUpdateWireRouting?: (wireId: string, routingStyle: 'curved' | 'orthogonal') => void;
  onUpdateWireWaypoints?: (wireId: string, waypoints: { x: number; y: number }[]) => void;
  onDeleteWire: (wireId: string) => void;
  onDropComponentFromSidebar: (defId: string, x: number, y: number) => void;
  zoom: number;
  snapToGrid: boolean;
  gridSize?: number;
  onToggleSnap?: () => void;
  onChangeGridSize?: (size: number) => void;
  wireRoutingMode?: 'curved' | 'orthogonal';
  onChangeRoutingMode?: (mode: 'curved' | 'orthogonal') => void;
  onSnapAllToGrid?: () => void;
  isSimulating: boolean;
  simulationValues?: any;
  elementStates?: Record<string, any>;
  wireStates?: Record<string, { voltage: number; currentAmps: number }>;
  avometerReadouts?: Record<string, any>;
  onUpdateComponentProperty?: (compId: string, key: string, value: any) => void;
  canvasTheme?: 'white' | 'dark';
  onToggleCanvasTheme?: () => void;
  isLeftSidebarOpen?: boolean;
  isRightSidebarOpen?: boolean;
  onToggleLeftSidebar?: () => void;
  onToggleRightSidebar?: () => void;
  onToggleMaximizeCanvas?: () => void;
  onComponentDragEnd?: () => void;
}

export const InteractiveCanvas: React.FC<InteractiveCanvasProps> = ({
  components,
  wires,
  definitionsMap,
  selectedComponentId,
  selectedComponentIds = [],
  selectedWireId,
  onSelectComponent,
  onSelectWire,
  onUpdateComponentPosition,
  onUpdateComponentPositions,
  onDeleteComponent,
  onRotateComponent,
  onMirrorComponent,
  onAddWire,
  onUpdateWireColor,
  onUpdateWireRouting,
  onUpdateWireWaypoints,
  onDeleteWire,
  onDropComponentFromSidebar,
  zoom,
  snapToGrid,
  gridSize = 20,
  onToggleSnap,
  onChangeGridSize,
  wireRoutingMode = 'orthogonal',
  onChangeRoutingMode,
  onSnapAllToGrid,
  isSimulating,
  simulationValues,
  elementStates,
  wireStates,
  avometerReadouts,
  onUpdateComponentProperty,
  canvasTheme = 'white',
  onToggleCanvasTheme,
  isLeftSidebarOpen = true,
  isRightSidebarOpen = true,
  onToggleLeftSidebar,
  onToggleRightSidebar,
  onToggleMaximizeCanvas,
  onComponentDragEnd
}) => {
  const isWhite = canvasTheme === 'white';
  const containerRef = useRef<HTMLDivElement>(null);

  // Pan offset (canvas dragging)
  const [panOffset, setPanOffset] = useState<{ x: number; y: number }>({ x: 40, y: 40 });
  const [isPanning, setIsPanning] = useState(false);
  const [panStart, setPanStart] = useState<{ x: number; y: number }>({ x: 0, y: 0 });

  // Component dragging state
  const [draggingCompId, setDraggingCompId] = useState<string | null>(null);
  // Multi-selection drag: start positions of every member + last delta,
  // so the whole group (and its internal wire bends) moves as one.
  const dragGroupRef = useRef<{ ids: string[]; starts: Map<string, { x: number; y: number }>; lastDelta: { x: number; y: number } } | null>(null);
  const lastMouseDownRef = useRef<{ id: string; at: number } | null>(null);
  const pressedButtonRef = React.useRef<string | null>(null);
  const [dragOffset, setDragOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });

  // Wiring state (drawing wire from pin to pin with interactive multi-segment bends)
  const [activeWiringOrigin, setActiveWiringOrigin] = useState<{
    compId: string;
    pinId: string;
    startX: number;
    startY: number;
    pinType: string;
  } | null>(null);
  const [activeWiringWaypoints, setActiveWiringWaypoints] = useState<{ x: number; y: number }[]>([]);
  const [draggingWaypoint, setDraggingWaypoint] = useState<{
    wireId: string;
    waypointIndex: number;
  } | null>(null);
  const [currentCursorPos, setCurrentCursorPos] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [hoveredPin, setHoveredPin] = useState<{ compId: string; pinId: string } | null>(null);

  // Magnetically snapped target pin during wiring
  const [magnetSnappedPin, setMagnetSnappedPin] = useState<{
    compId: string;
    pinId: string;
    pinName: string;
    x: number;
    y: number;
  } | null>(null);

  // Context Menu state
  const [contextMenu, setContextMenu] = useState<{
    type: 'component' | 'wire';
    targetId: string;
    x: number;
    y: number;
  } | null>(null);

  // Colour chosen in the top bar for the next wire drawn (null = auto by pin type)
  const [nextWireColor, setNextWireColor] = useState<string | null>(null);

  // Floating wire color & routing toolbar coordinates
  const [wireColorPickerPos, setWireColorPickerPos] = useState<{ x: number; y: number } | null>(null);

  // Helper: calculate absolute pin canvas coordinates
  const getPinAbsoluteCoords = useCallback((compId: string, pinId: string) => {
    const comp = components.find(c => c.id === compId);
    if (!comp) return { x: 0, y: 0 };
    const def = definitionsMap[comp.defId];
    if (!def) return { x: comp.x, y: comp.y };

    const pin = def.pins.find(p => p.id === pinId);
    if (!pin) return { x: comp.x, y: comp.y };

    const pinX = pin.x !== undefined ? pin.x : (((pin as any).x_percent ?? 50) / 100) * def.width;
    const pinY = pin.y !== undefined ? pin.y : (((pin as any).y_percent ?? 50) / 100) * def.height;
    const local = transformLocalPoint(pinX, pinY, def.width, def.height, comp);
    return { x: comp.x + local.x, y: comp.y + local.y };
  }, [components, definitionsMap]);

  // Convert client mouse event to canvas space
  const screenToCanvasCoords = useCallback((clientX: number, clientY: number) => {
    if (!containerRef.current) return { x: 0, y: 0 };
    const rect = containerRef.current.getBoundingClientRect();
    const x = (clientX - rect.left - panOffset.x) / zoom;
    const y = (clientY - rect.top - panOffset.y) / zoom;
    return { x, y };
  }, [panOffset, zoom]);

  // Magnetic pin search within distance
  const findNearestPin = useCallback((
    canvasPos: { x: number; y: number },
    excludeCompId?: string,
    excludePinId?: string,
    maxDistance = 24
  ) => {
    let nearest: { compId: string; pinId: string; pin: ComponentPin; x: number; y: number; distance: number } | null = null;
    
    for (const comp of components) {
      const def = definitionsMap[comp.defId];
      if (!def) continue;
      for (const pin of def.pins) {
        if (excludeCompId && comp.id === excludeCompId && excludePinId && pin.id === excludePinId) {
          continue;
        }
        const local = transformLocalPoint(pin.x, pin.y, def.width, def.height, comp);
        const pinCoords = { x: comp.x + local.x, y: comp.y + local.y };
        const dist = Math.hypot(canvasPos.x - pinCoords.x, canvasPos.y - pinCoords.y);
        if (dist <= maxDistance) {
          if (!nearest || dist < nearest.distance) {
            nearest = {
              compId: comp.id,
              pinId: pin.id,
              pin,
              x: pinCoords.x,
              y: pinCoords.y,
              distance: dist
            };
          }
        }
      }
    }
    return nearest;
  }, [components, definitionsMap]);

  // Calculate smart alignment guides when dragging a component
  const alignmentGuides = useMemo(() => {
    if (!draggingCompId || !snapToGrid) return { horizontal: [] as number[], vertical: [] as number[] };

    const draggingComp = components.find(c => c.id === draggingCompId);
    if (!draggingComp) return { horizontal: [], vertical: [] };
    const draggingDef = definitionsMap[draggingComp.defId];
    const dWidth = draggingDef?.width || 80;
    const dHeight = draggingDef?.height || 60;
    const dCenterX = draggingComp.x + dWidth / 2;
    const dCenterY = draggingComp.y + dHeight / 2;

    const hGuides: number[] = [];
    const vGuides: number[] = [];

    const threshold = 6;

    for (const comp of components) {
      if (comp.id === draggingCompId) continue;
      const def = definitionsMap[comp.defId];
      const width = def?.width || 80;
      const height = def?.height || 60;
      const centerX = comp.x + width / 2;
      const centerY = comp.y + height / 2;

      // Vertical alignment matches (X axis)
      if (Math.abs(comp.x - draggingComp.x) < threshold) vGuides.push(comp.x);
      else if (Math.abs(comp.x + width - (draggingComp.x + dWidth)) < threshold) vGuides.push(comp.x + width);
      else if (Math.abs(centerX - dCenterX) < threshold) vGuides.push(centerX);

      // Horizontal alignment matches (Y axis)
      if (Math.abs(comp.y - draggingComp.y) < threshold) hGuides.push(comp.y);
      else if (Math.abs(comp.y + height - (draggingComp.y + dHeight)) < threshold) hGuides.push(comp.y + height);
      else if (Math.abs(centerY - dCenterY) < threshold) hGuides.push(centerY);
    }

    return {
      horizontal: Array.from(new Set(hGuides)).slice(0, 3),
      vertical: Array.from(new Set(vGuides)).slice(0, 3)
    };
  }, [draggingCompId, components, definitionsMap, snapToGrid]);

  // Generate SVG path for a wire based on mode (Curved or 90° Manhattan Orthogonal) with optional waypoints
  const getWirePathData = useCallback((
    start: { x: number; y: number },
    end: { x: number; y: number },
    style: 'curved' | 'orthogonal' = wireRoutingMode,
    currentGridSize = gridSize,
    waypoints: { x: number; y: number }[] = []
  ) => {
    const points = [start, ...waypoints, end];

    // Standard 2-point wire (no custom bends)
    if (points.length === 2) {
      if (style === 'orthogonal') {
        const dx = end.x - start.x;
        const dy = end.y - start.y;

        if (Math.abs(dx) < 6 || Math.abs(dy) < 6) {
          return `M ${start.x} ${start.y} L ${end.x} ${end.y}`;
        }

        // Step midpoint snapped to grid coordinate
        const midXRaw = (start.x + end.x) / 2;
        const midX = snapToGrid ? Math.round(midXRaw / currentGridSize) * currentGridSize : midXRaw;
        const radius = 8;

        const signY = dy > 0 ? 1 : -1;
        const signStartX = midX >= start.x ? 1 : -1;
        const signEndX = end.x >= midX ? 1 : -1;

        const r1 = Math.min(radius, Math.abs(midX - start.x) / 2, Math.abs(dy) / 2);
        const r2 = Math.min(radius, Math.abs(end.x - midX) / 2, Math.abs(dy) / 2);

        return `M ${start.x} ${start.y} ` +
          `L ${midX - signStartX * r1} ${start.y} ` +
          `Q ${midX} ${start.y} ${midX} ${start.y + signY * r1} ` +
          `L ${midX} ${end.y - signY * r2} ` +
          `Q ${midX} ${end.y} ${midX + signEndX * r2} ${end.y} ` +
          `L ${end.x} ${end.y}`;
      } else {
        // Natural curved catenary jumper wire
        const dx = end.x - start.x;
        const dy = end.y - start.y;
        const distance = Math.hypot(dx, dy);
        const sag = Math.min(80, Math.max(30, distance * 0.25));

        const cp1X = start.x + dx * 0.25;
        const cp1Y = start.y + dy * 0.25 + sag;
        const cp2X = start.x + dx * 0.75;
        const cp2Y = start.y + dy * 0.75 + sag;

        return `M ${start.x} ${start.y} C ${cp1X} ${cp1Y}, ${cp2X} ${cp2Y}, ${end.x} ${end.y}`;
      }
    }

    // Multi-point wire with custom bends / waypoints
    if (style === 'orthogonal') {
      let path = `M ${points[0].x} ${points[0].y}`;
      const cornerRadius = 10;

      for (let i = 1; i < points.length - 1; i++) {
        const prev = points[i - 1];
        const curr = points[i];
        const next = points[i + 1];

        const v1x = prev.x - curr.x;
        const v1y = prev.y - curr.y;
        const len1 = Math.hypot(v1x, v1y);

        const v2x = next.x - curr.x;
        const v2y = next.y - curr.y;
        const len2 = Math.hypot(v2x, v2y);

        if (len1 === 0 || len2 === 0) {
          path += ` L ${curr.x} ${curr.y}`;
          continue;
        }

        const r = Math.min(cornerRadius, len1 / 2, len2 / 2);
        const pStart = {
          x: curr.x + (v1x / len1) * r,
          y: curr.y + (v1y / len1) * r
        };
        const pEnd = {
          x: curr.x + (v2x / len2) * r,
          y: curr.y + (v2y / len2) * r
        };

        path += ` L ${pStart.x} ${pStart.y} Q ${curr.x} ${curr.y} ${pEnd.x} ${pEnd.y}`;
      }

      const last = points[points.length - 1];
      path += ` L ${last.x} ${last.y}`;
      return path;
    } else {
      // Natural smooth curve passing gracefully through all bend points
      let path = `M ${points[0].x} ${points[0].y}`;
      for (let i = 0; i < points.length - 1; i++) {
        const p0 = i > 0 ? points[i - 1] : points[i];
        const p1 = points[i];
        const p2 = points[i + 1];
        const p3 = i < points.length - 2 ? points[i + 2] : p2;

        const tension = 0.25;
        const cp1x = p1.x + (p2.x - p0.x) * tension;
        const cp1y = p1.y + (p2.y - p0.y) * tension;
        const cp2x = p2.x - (p3.x - p1.x) * tension;
        const cp2y = p2.y - (p3.y - p1.y) * tension;

        path += ` C ${cp1x} ${cp1y}, ${cp2x} ${cp2y}, ${p2.x} ${p2.y}`;
      }
      return path;
    }
  }, [wireRoutingMode, gridSize, snapToGrid]);

  // Keyboard shortcut listener: Escape cancels active wiring, Backspace undoes last bend
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (['INPUT', 'TEXTAREA'].includes((e.target as HTMLElement).tagName)) {
        return;
      }

      if (e.key === 'Escape') {
        setActiveWiringOrigin(null);
        setActiveWiringWaypoints([]);
        setDraggingWaypoint(null);
        setMagnetSnappedPin(null);
        setContextMenu(null);
        setWireColorPickerPos(null);
      } else if (e.key === 'Backspace' || (e.ctrlKey && e.key === 'z') || (e.metaKey && e.key === 'z')) {
        if (activeWiringOrigin && activeWiringWaypoints.length > 0) {
          e.preventDefault();
          setActiveWiringWaypoints(prev => prev.slice(0, -1));
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeWiringOrigin, activeWiringWaypoints.length]);

  // Handle Drag Over & Drop from Library with Grid Snap
  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const rawData = e.dataTransfer.getData('application/json');
    if (!rawData) return;
    try {
      const data = JSON.parse(rawData);
      if (data.defId) {
        const { x, y } = screenToCanvasCoords(e.clientX, e.clientY);
        const finalX = snapToGrid ? Math.round(x / gridSize) * gridSize : x;
        const finalY = snapToGrid ? Math.round(y / gridSize) * gridSize : y;
        onDropComponentFromSidebar(data.defId, Math.max(gridSize, finalX - 40), Math.max(gridSize, finalY - 40));
      }
    } catch (err) {
      console.error("Drop parsing failed", err);
    }
  };

  // Mouse Down on background (panning, deselecting, or placing a wire bend point)
  const handleCanvasMouseDown = (e: React.MouseEvent) => {
    // If actively routing a wire, left click on open canvas adds an intermediate bend point!
    if (activeWiringOrigin && e.button === 0) {
      e.stopPropagation();
      const rawPos = screenToCanvasCoords(e.clientX, e.clientY);
      const pt = snapToGrid 
        ? { x: Math.round(rawPos.x / gridSize) * gridSize, y: Math.round(rawPos.y / gridSize) * gridSize }
        : rawPos;
      setActiveWiringWaypoints(prev => [...prev, pt]);
      return;
    }

    if (e.button === 1 || (e.button === 0 && e.target === containerRef.current)) {
      setIsPanning(true);
      setPanStart({ x: e.clientX - panOffset.x, y: e.clientY - panOffset.y });
      onSelectComponent(null);
      onSelectWire(null);
      setContextMenu(null);
      setWireColorPickerPos(null);
    }
  };

  // Mouse Move on Canvas (handles component drag, wire drawing, waypoint dragging, magnetic pin snap, coordinate HUD)
  const handleCanvasMouseMove = (e: React.MouseEvent) => {
    const rawPos = screenToCanvasCoords(e.clientX, e.clientY);
    setCurrentCursorPos(rawPos);

    if (isPanning) {
      setPanOffset({
        x: e.clientX - panStart.x,
        y: e.clientY - panStart.y
      });
      return;
    }

    // Dragging an existing wire waypoint (bend point)
    if (draggingWaypoint) {
      const finalX = snapToGrid ? Math.round(rawPos.x / gridSize) * gridSize : rawPos.x;
      const finalY = snapToGrid ? Math.round(rawPos.y / gridSize) * gridSize : rawPos.y;
      const targetWire = wires.find(w => w.id === draggingWaypoint.wireId);
      if (targetWire && onUpdateWireWaypoints) {
        const newWaypoints = [...(targetWire.waypoints || [])];
        if (newWaypoints[draggingWaypoint.waypointIndex]) {
          newWaypoints[draggingWaypoint.waypointIndex] = { x: finalX, y: finalY };
          onUpdateWireWaypoints(draggingWaypoint.wireId, newWaypoints);
        }
      }
      return;
    }

    // Component Dragging with Snap (single or whole multi-selection)
    if (draggingCompId) {
      const newX = rawPos.x - dragOffset.x;
      const newY = rawPos.y - dragOffset.y;
      // Two-leg parts snap their legs into breadboard holes when close,
      // so they can be inserted directly with no wires (real-board style).
      const dragging = components.find(c => c.id === draggingCompId);
      const holeSnap = dragging ? snapOffset({ ...dragging, x: newX, y: newY }, components) : null;
      let finalX = holeSnap ? newX + holeSnap.dx : (snapToGrid ? Math.round(newX / gridSize) * gridSize : newX);
      let finalY = holeSnap ? newY + holeSnap.dy : (snapToGrid ? Math.round(newY / gridSize) * gridSize : newY);
      finalX = Math.max(gridSize / 2, finalX);
      finalY = Math.max(gridSize / 2, finalY);
      const group = dragGroupRef.current;
      if (group && group.ids.length > 1 && onUpdateComponentPositions) {
        const start = group.starts.get(draggingCompId);
        if (start) {
          let dx = finalX - start.x;
          let dy = finalY - start.y;
          // Keep every member on the canvas.
          for (const id of group.ids) {
            const s = group.starts.get(id)!;
            dx = Math.max(dx, gridSize / 2 - s.x);
            dy = Math.max(dy, gridSize / 2 - s.y);
          }
          const updates = group.ids.map(id => {
            const s = group.starts.get(id)!;
            return { id, x: s.x + dx, y: s.y + dy };
          });
          onUpdateComponentPositions(updates, { x: dx - group.lastDelta.x, y: dy - group.lastDelta.y }, group.ids);
          group.lastDelta = { x: dx, y: dy };
          return;
        }
      }
      onUpdateComponentPosition(draggingCompId, finalX, finalY);
      return;
    }

    // Active Wire Drawing Magnetic Snap Detection
    if (activeWiringOrigin) {
      const nearest = findNearestPin(rawPos, activeWiringOrigin.compId, activeWiringOrigin.pinId, 24);
      if (nearest) {
        setMagnetSnappedPin({
          compId: nearest.compId,
          pinId: nearest.pinId,
          pinName: nearest.pin.name,
          x: nearest.x,
          y: nearest.y
        });
      } else {
        setMagnetSnappedPin(null);
      }
    }
  };

  // Mouse Up on Canvas
  const handleCanvasMouseUp = () => {
    setIsPanning(false);
    if (draggingCompId) {
      setDraggingCompId(null);
      dragGroupRef.current = null;
      if (onComponentDragEnd) onComponentDragEnd();
    } else {
      setDraggingCompId(null);
      dragGroupRef.current = null;
    }
    if (draggingWaypoint) {
      setDraggingWaypoint(null);
    }
    if (activeWiringOrigin) {
      // If released while magnetically snapped to a pin, connect wire with all placed waypoints!
      if (magnetSnappedPin && (magnetSnappedPin.compId !== activeWiringOrigin.compId || magnetSnappedPin.pinId !== activeWiringOrigin.pinId)) {
        let recommendedColor = '#3b82f6';
        if (activeWiringOrigin.pinType === 'power') recommendedColor = '#ef4444';
        else if (activeWiringOrigin.pinType === 'gnd') recommendedColor = '#0f172a';
        else if (activeWiringOrigin.pinType === 'analog') recommendedColor = '#22c55e';

        onAddWire(
          activeWiringOrigin.compId,
          activeWiringOrigin.pinId,
          magnetSnappedPin.compId,
          magnetSnappedPin.pinId,
          nextWireColor || recommendedColor,
          wireRoutingMode,
          activeWiringWaypoints
        );
        setActiveWiringOrigin(null);
        setActiveWiringWaypoints([]);
        setMagnetSnappedPin(null);
      }
    }
  };

  // Pin Interaction: Mouse Down on Pin to start drawing wire or connect to destination pin
  const handlePinMouseDown = (e: React.MouseEvent, compId: string, pin: ComponentPin) => {
    e.stopPropagation();

    // If currently wiring and clicked another pin, complete connection!
    if (activeWiringOrigin) {
      if (activeWiringOrigin.compId === compId && activeWiringOrigin.pinId === pin.id) {
        return;
      }
      let recommendedColor = '#3b82f6';
      if (activeWiringOrigin.pinType === 'power' || pin.type === 'power') recommendedColor = '#ef4444';
      else if (activeWiringOrigin.pinType === 'gnd' || pin.type === 'gnd') recommendedColor = '#0f172a';
      else if (activeWiringOrigin.pinType === 'analog' || pin.type === 'analog') recommendedColor = '#22c55e';

      onAddWire(activeWiringOrigin.compId, activeWiringOrigin.pinId, compId, pin.id, nextWireColor || recommendedColor, wireRoutingMode, activeWiringWaypoints);
      setActiveWiringOrigin(null);
      setActiveWiringWaypoints([]);
      setMagnetSnappedPin(null);
      return;
    }

    const pinCoords = getPinAbsoluteCoords(compId, pin.id);
    setActiveWiringOrigin({
      compId,
      pinId: pin.id,
      startX: pinCoords.x,
      startY: pinCoords.y,
      pinType: pin.type
    });
    setActiveWiringWaypoints([]);
    setContextMenu(null);
    setWireColorPickerPos(null);
  };

  // Pin Interaction: Mouse Up on Pin to complete wire
  const handlePinMouseUp = (e: React.MouseEvent, compId: string, pin: ComponentPin) => {
    e.stopPropagation();
    if (activeWiringOrigin) {
      if (activeWiringOrigin.compId === compId && activeWiringOrigin.pinId === pin.id) {
        return;
      }

      let recommendedColor = '#3b82f6';
      if (activeWiringOrigin.pinType === 'power' || pin.type === 'power') {
        recommendedColor = '#ef4444';
      } else if (activeWiringOrigin.pinType === 'gnd' || pin.type === 'gnd') {
        recommendedColor = '#0f172a';
      } else if (activeWiringOrigin.pinType === 'analog' || pin.type === 'analog') {
        recommendedColor = '#22c55e';
      }

      onAddWire(activeWiringOrigin.compId, activeWiringOrigin.pinId, compId, pin.id, nextWireColor || recommendedColor, wireRoutingMode, activeWiringWaypoints);
      setActiveWiringOrigin(null);
      setActiveWiringWaypoints([]);
      setMagnetSnappedPin(null);
    }
  };

  // Component Drag Start
  const handleComponentMouseDown = (e: React.MouseEvent, comp: PlacedComponent) => {
    if (e.button !== 0) return;

    // If in active wiring mode, clicking on component places a bend point over it!
    if (activeWiringOrigin) {
      e.stopPropagation();
      const rawPos = screenToCanvasCoords(e.clientX, e.clientY);
      const pt = snapToGrid 
        ? { x: Math.round(rawPos.x / gridSize) * gridSize, y: Math.round(rawPos.y / gridSize) * gridSize }
        : rawPos;
      setActiveWiringWaypoints(prev => [...prev, pt]);
      return;
    }

    e.stopPropagation();
    lastMouseDownRef.current = { id: comp.id, at: Date.now() };
    // Ctrl/Cmd+click (or Shift+click): add to / remove from the
    // multi-selection without starting a drag or pressing anything.
    if (e.ctrlKey || e.metaKey || e.shiftKey) {
      onSelectComponent(comp.id, { toggle: true });
      onSelectWire(null);
      setContextMenu(null);
      setWireColorPickerPos(null);
      return;
    }
    const inMultiSelection = selectedComponentIds.length > 1 && selectedComponentIds.includes(comp.id);
    // Push button: a click IS the press. Hold = pressed, release = released.
    // No selection, no panel, no drag (right-click still opens its menu).
    // Exception: inside a multi-selection it drags with the group.
    if (comp.defId === 'push-button' && !inMultiSelection) {
      pressedButtonRef.current = comp.id;
      onUpdateComponentProperty?.(comp.id, 'isPressed', true);
      onUpdateComponentProperty?.(comp.id, 'sensorValue', 100);
      const release = () => {
        if (pressedButtonRef.current === comp.id) pressedButtonRef.current = null;
        onUpdateComponentProperty?.(comp.id, 'isPressed', false);
        onUpdateComponentProperty?.(comp.id, 'sensorValue', 0);
        window.removeEventListener('mouseup', release);
      };
      window.addEventListener('mouseup', release);
      return;
    }
    // Plain click on a group member keeps the group and drags it all;
    // plain click elsewhere starts a fresh single selection.
    const groupIds = inMultiSelection ? [...selectedComponentIds] : [comp.id];
    if (!inMultiSelection) onSelectComponent(comp.id);
    onSelectWire(null);
    setContextMenu(null);
    setWireColorPickerPos(null);
    dragGroupRef.current = {
      ids: groupIds,
      starts: new Map(components.filter(c => groupIds.includes(c.id)).map(c => [c.id, { x: c.x, y: c.y }])),
      lastDelta: { x: 0, y: 0 },
    };

    const canvasPos = screenToCanvasCoords(e.clientX, e.clientY);
    setDraggingCompId(comp.id);
    setDragOffset({
      x: canvasPos.x - comp.x,
      y: canvasPos.y - comp.y
    });
  };

  // Wire Selection & Floating Color Picker
  const handleWireClick = (e: React.MouseEvent, wire: CircuitWire) => {
    e.stopPropagation();
    onSelectWire(wire.id);
    onSelectComponent(null);
    setContextMenu(null);

    setWireColorPickerPos({
      x: e.clientX,
      y: e.clientY - 40
    });
  };

  // Double Click on wire adds a bend point at clicked coordinates
  const handleWireDoubleClick = (e: React.MouseEvent, wire: CircuitWire) => {
    e.stopPropagation();
    const rawPos = screenToCanvasCoords(e.clientX, e.clientY);
    const pt = snapToGrid 
      ? { x: Math.round(rawPos.x / gridSize) * gridSize, y: Math.round(rawPos.y / gridSize) * gridSize }
      : rawPos;
    if (onUpdateWireWaypoints) {
      const current = wire.waypoints || [];
      onUpdateWireWaypoints(wire.id, [...current, pt]);
    }
  };

  // Context Menu Handler
  const handleContextMenu = (e: React.MouseEvent, type: 'component' | 'wire', targetId: string) => {
    e.preventDefault();
    e.stopPropagation();
    // Right-click keeps a multi-selection when the part belongs to it.
    if (type === 'component' && !selectedComponentIds.includes(targetId)) onSelectComponent(targetId);
    setContextMenu({
      type,
      targetId,
      x: e.clientX,
      y: e.clientY
    });
  };

  // Computed end coordinate for active drawing wire
  const activeWireEndpoint = useMemo(() => {
    if (!activeWiringOrigin) return currentCursorPos;
    if (magnetSnappedPin) {
      return { x: magnetSnappedPin.x, y: magnetSnappedPin.y };
    }
    if (snapToGrid) {
      return {
        x: Math.round(currentCursorPos.x / gridSize) * gridSize,
        y: Math.round(currentCursorPos.y / gridSize) * gridSize
      };
    }
    return currentCursorPos;
  }, [activeWiringOrigin, magnetSnappedPin, snapToGrid, gridSize, currentCursorPos]);

  // Selected wire object
  const selectedWire = useMemo(() => {
    return wires.find(w => w.id === selectedWireId) || null;
  }, [wires, selectedWireId]);

  return (
    <div
      ref={containerRef}
      role="region"
      aria-label={`Circuit canvas, ${components.length} components, ${wires.length} wires. Tab to a component to select it, arrow keys move it, R rotates, Delete removes it. Control A selects all components, Control click adds or removes one from the selection. Tab to a pin and press Enter to start or finish a wire.`}
      onMouseDown={handleCanvasMouseDown}
      onMouseMove={handleCanvasMouseMove}
      onMouseUp={handleCanvasMouseUp}
      onDragOver={handleDragOver}
      onDrop={handleDrop}
      className={cn(
        "flex-1 h-full relative overflow-hidden select-none cursor-crosshair transition-colors duration-200",
        isWhite ? "bg-white text-slate-800" : "bg-slate-950 text-slate-200"
      )}
      style={{
        backgroundImage: isWhite
          ? (snapToGrid 
              ? `radial-gradient(circle, #0284c7 1.5px, transparent 1.5px), radial-gradient(circle, #94a3b8 1.1px, transparent 1.1px)`
              : `radial-gradient(circle, #cbd5e1 1.2px, transparent 1.2px)`)
          : (snapToGrid 
              ? `radial-gradient(circle, #38bdf8 1.4px, transparent 1.4px), radial-gradient(circle, #334155 1.1px, transparent 1.1px)`
              : `radial-gradient(circle, #334155 1.2px, transparent 1.2px)`),
        backgroundSize: snapToGrid
          ? `${gridSize * 2 * zoom}px ${gridSize * 2 * zoom}px, ${gridSize * zoom}px ${gridSize * zoom}px`
          : `${20 * zoom}px ${20 * zoom}px`,
        backgroundPosition: `${panOffset.x}px ${panOffset.y}px`
      }}
    >
      {/* Top Left: Informative floating hint badge */}
      <div className={cn(
        "absolute top-3 left-4 z-30 pointer-events-none flex items-center gap-2.5 text-[11px] px-3 py-1.5 rounded-2xl shadow-md backdrop-blur-md transition-colors max-w-[340px]",
        isWhite 
          ? "bg-white/95 text-slate-700 border border-slate-200/90 shadow-slate-200/50 ring-1 ring-slate-900/5"
          : "bg-slate-900/85 text-slate-300 border border-slate-800 shadow-xl"
      )}>
        {activeWiringOrigin ? (
          <>
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 ring-2 ring-emerald-400/50 animate-pulse" />
            <span className="font-bold text-emerald-600 dark:text-emerald-400">
              Wiring Mode {activeWiringWaypoints.length > 0 ? `(${activeWiringWaypoints.length} bend${activeWiringWaypoints.length === 1 ? '' : 's'})` : ''}
            </span>
            <span className={isWhite ? "text-slate-300" : "text-slate-600"}>|</span>
            <span className={isWhite ? "text-slate-600 font-medium" : "text-slate-300 font-medium"}>
              Click canvas to add bends · Click target pin to connect · Backspace to undo bend · Esc to cancel
            </span>
          </>
        ) : (
          <>
            <span className={cn(
              "w-2 h-2 rounded-full",
              snapToGrid ? "bg-sky-500 ring-2 ring-sky-400/30 animate-pulse" : (isWhite ? "bg-slate-400" : "bg-slate-500")
            )} />
            <span className="font-medium">
              {snapToGrid ? `Grid Snap (${gridSize}px)` : 'Free Drag'} · Wire: {wireRoutingMode === 'orthogonal' ? '90° Manhattan' : 'Curved'}
            </span>
            <span className={isWhite ? "text-slate-300 hidden sm:inline" : "text-slate-500 hidden sm:inline"}>|</span>
            <span className={isWhite ? "text-slate-500 hidden sm:inline" : "text-slate-400 hidden sm:inline"}>
              Click pin to wire (click canvas to bend) · Select wire & drag handles to bend
            </span>
          </>
        )}
      </div>

      {/* Floating Canvas Grid & Wiring HUD Toolbar (Top Right) */}
      <div className={cn(
        "absolute top-3 right-4 z-20 flex flex-wrap justify-end items-center gap-2 backdrop-blur-md p-1 rounded-xl shadow-md transition-colors max-w-[calc(100%-380px)] min-w-[300px]",
        isWhite 
          ? "bg-white/95 border border-slate-200/90 shadow-slate-200/50 ring-1 ring-slate-900/5 text-slate-700" 
          : "bg-slate-900/90 border border-slate-800 shadow-xl text-slate-300"
      )}>
        {/* Canvas Theme Selector: White Workbench vs Dark Blueprint */}
        {onToggleCanvasTheme && (
          <button aria-label="Toggle Canvas Theme: White Lab Canvas (Default) / Dark Blueprint [Press T]" aria-pressed={!isWhite}
            onClick={onToggleCanvasTheme}
            className={cn(
              "flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold transition-all border",
              isWhite 
                ? "bg-sky-50 border-sky-300 text-sky-800 shadow-xs" 
                : "bg-slate-800 border-slate-700 text-slate-300 hover:text-white"
            )}
            title="Toggle Canvas Theme: White Lab Canvas (Default) / Dark Blueprint [Press T]"
          >
            {isWhite ? (
              <>
                <Sun className="w-3.5 h-3.5 text-amber-500 fill-amber-400" />
                <span className="font-bold text-[11px]">White Canvas</span>
              </>
            ) : (
              <>
                <Moon className="w-3.5 h-3.5 text-sky-400" />
                <span className="text-[11px]">Dark Canvas</span>
              </>
            )}
          </button>
        )}

        <div className={cn("w-px h-4", isWhite ? "bg-slate-200" : "bg-slate-800")} />

        {/* Snap Toggle Button */}
        <button aria-label={`Toggle Grid Snapping (${snapToGrid ? 'Active' : 'Disabled'})`}
          onClick={onToggleSnap} aria-pressed={snapToGrid}
          className={cn(
            "flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold transition-all",
            snapToGrid 
              ? "bg-sky-500/20 text-sky-500 border border-sky-500/40 shadow-xs" 
              : (isWhite ? "text-slate-500 hover:text-slate-900 hover:bg-slate-100" : "text-slate-400 hover:text-white hover:bg-slate-800")
          )}
          title={`Toggle Grid Snapping (${snapToGrid ? 'Active' : 'Disabled'})`}
        >
          <Magnet className={cn("w-3.5 h-3.5", snapToGrid && "text-sky-500 animate-pulse")} />
          <span>Snap {snapToGrid ? 'ON' : 'OFF'}</span>
        </button>

        {/* Grid Size Selectors */}
        {snapToGrid && onChangeGridSize && (
          <div className={cn(
            "flex items-center rounded-lg p-0.5 border text-[11px]",
            isWhite ? "bg-slate-100/90 border-slate-200" : "bg-slate-950/80 border-slate-800"
          )}>
            {[10, 20, 40].map(size => (
              <button aria-label={`Snap resolution: ${size}px`}
                key={size}
                onClick={() => onChangeGridSize(size)} aria-pressed={gridSize === size}
                className={cn(
                  "px-2 py-0.5 rounded font-mono font-medium transition-colors",
                  gridSize === size 
                    ? "bg-sky-500 text-white font-bold" 
                    : (isWhite ? "text-slate-600 hover:text-slate-900" : "text-slate-400 hover:text-slate-200")
                )}
                title={`Snap resolution: ${size}px`}
              >
                {size}px
              </button>
            ))}
          </div>
        )}

        <div className={cn("w-px h-4", isWhite ? "bg-slate-200" : "bg-slate-800")} />

        {/* Wire Routing Mode Selector (90° Orthogonal vs Curved) */}
        {onChangeRoutingMode && (
          <div className={cn(
            "flex items-center rounded-lg p-0.5 border text-[11px]",
            isWhite ? "bg-slate-100/90 border-slate-200" : "bg-slate-950/80 border-slate-800"
          )}>
            <button aria-label="Orthogonal 90° Manhattan wire routing (PCB / Breadboard style)"
              onClick={() => onChangeRoutingMode('orthogonal')} aria-pressed={wireRoutingMode === 'orthogonal'}
              className={cn(
                "flex items-center gap-1 px-2 py-0.5 rounded font-medium transition-colors",
                wireRoutingMode === 'orthogonal' 
                  ? "bg-indigo-600 text-white shadow-xs font-bold" 
                  : (isWhite ? "text-slate-600 hover:text-slate-900" : "text-slate-400 hover:text-slate-200")
              )}
              title="Orthogonal 90° Manhattan wire routing (PCB / Breadboard style)"
            >
              <CornerDownRight className="w-3 h-3" />
              <span>90° Grid</span>
            </button>
            <button aria-label="Curved jumper wire with natural gravity sag"
              onClick={() => onChangeRoutingMode('curved')} aria-pressed={wireRoutingMode === 'curved'}
              className={cn(
                "flex items-center gap-1 px-2 py-0.5 rounded font-medium transition-colors",
                wireRoutingMode === 'curved' 
                  ? "bg-indigo-600 text-white shadow-xs font-bold" 
                  : (isWhite ? "text-slate-600 hover:text-slate-900" : "text-slate-400 hover:text-slate-200")
              )}
              title="Curved jumper wire with natural gravity sag"
            >
              <Spline className="w-3 h-3" />
              <span>Curved</span>
            </button>
          </div>
        )}

        {/* Align All Components to Grid */}
        {onSnapAllToGrid && (
          <button aria-label="Snap all existing components on canvas to the nearest grid coordinate"
            onClick={onSnapAllToGrid}
            className={cn(
              "flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-medium transition-colors",
              isWhite 
                ? "text-slate-600 hover:text-sky-600 hover:bg-slate-100" 
                : "text-slate-300 hover:text-sky-300 hover:bg-slate-800"
            )}
            title="Snap all existing components on canvas to the nearest grid coordinate"
          >
            <Grid className="w-3.5 h-3.5 text-sky-500" />
            <span className="hidden md:inline">Align All</span>
          </button>
        )}

        <div className={cn("w-px h-4", isWhite ? "bg-slate-200" : "bg-slate-800")} />

        {/* Wire colour — always in this top bar: recolours the selected
            wire, or sets the colour of the next wire you draw */}
        <div className="flex items-center gap-1" title="Wire colour: applies to the selected wire, or to the next wire you draw">
          <Palette className={cn("w-3.5 h-3.5", isWhite ? "text-slate-500" : "text-slate-400")} />
          <span className="text-[11px] font-semibold hidden lg:inline">Wire</span>
          {WIRE_COLOR_PRESETS.map((c) => {
            const active = selectedWire ? selectedWire.color === c.hex : nextWireColor === c.hex;
            return (
              <button aria-label={`${c.name} — ${c.label}${selectedWire ? ' (selected wire)' : ' (next wire)'}`}
                key={c.name}
                aria-pressed={active}
                onClick={() => {
                  if (selectedWire) onUpdateWireColor(selectedWire.id, c.hex);
                  else setNextWireColor(nextWireColor === c.hex ? null : c.hex);
                }}
                className={cn(
                  "w-4 h-4 rounded-full border hover:scale-125 transition-transform",
                  isWhite ? "border-slate-300" : "border-slate-600",
                  active && "ring-2 ring-sky-500 scale-110"
                )}
                style={{ backgroundColor: c.hex }}
                title={`${c.name} — ${c.label}${selectedWire ? ' (selected wire)' : ' (next wire)'}`}
              />
            );
          })}
        </div>

        <div className={cn("w-px h-4", isWhite ? "bg-slate-200" : "bg-slate-800")} />

        {/* Quick Sidebar Toggles inside Canvas HUD */}
        {onToggleLeftSidebar && (
          <button aria-label={isLeftSidebarOpen ? "Hide Component Library (Left Bar) [Press []" : "Show Component Library (Left Bar) [Press []"}
            onClick={onToggleLeftSidebar}
            className={cn(
              "p-1.5 rounded-lg text-xs font-semibold transition-all border",
              isLeftSidebarOpen
                ? (isWhite ? "bg-slate-100 text-slate-800 border-slate-300" : "bg-slate-800 text-white border-slate-700")
                : (isWhite ? "bg-sky-50 text-sky-600 border-sky-300 font-bold" : "bg-sky-500/20 text-sky-300 border-sky-500/40")
            )}
            title={isLeftSidebarOpen ? "Hide Component Library (Left Bar) [Press []" : "Show Component Library (Left Bar) [Press []"}
          >
            <PanelLeft className="w-3.5 h-3.5" />
          </button>
        )}

        {onToggleRightSidebar && (
          <button aria-label={isRightSidebarOpen ? "Hide Inspector & Code (Right Bar) [Press ]]" : "Show Inspector & Code (Right Bar) [Press ]]" }
            onClick={onToggleRightSidebar}
            className={cn(
              "p-1.5 rounded-lg text-xs font-semibold transition-all border",
              isRightSidebarOpen
                ? (isWhite ? "bg-slate-100 text-slate-800 border-slate-300" : "bg-slate-800 text-white border-slate-700")
                : (isWhite ? "bg-sky-50 text-sky-600 border-sky-300 font-bold" : "bg-sky-500/20 text-sky-300 border-sky-500/40")
            )}
            title={isRightSidebarOpen ? "Hide Inspector & Code (Right Bar) [Press ]]" : "Show Inspector & Code (Right Bar) [Press ]]" }
          >
            <PanelRight className="w-3.5 h-3.5" />
          </button>
        )}

        {/* Maximize Canvas / Zen Mode Button */}
        {onToggleMaximizeCanvas && (
          <button aria-label={!isLeftSidebarOpen && !isRightSidebarOpen ? "Restore Sidebars [Press \\]" : "Maximize Canvas / Zen Mode (Hide Both Bars) [Press \\]"}
            onClick={onToggleMaximizeCanvas}
            className={cn(
              "p-1.5 rounded-lg text-xs font-semibold transition-all border",
              !isLeftSidebarOpen && !isRightSidebarOpen
                ? (isWhite ? "bg-sky-100 text-sky-800 border-sky-300" : "bg-sky-500/20 text-sky-300 border-sky-500/40")
                : (isWhite ? "bg-slate-100 text-slate-600 border-slate-300 hover:text-slate-900" : "bg-slate-800 text-slate-400 border-slate-700 hover:text-white")
            )}
            title={!isLeftSidebarOpen && !isRightSidebarOpen ? "Restore Sidebars [Press \\]" : "Maximize Canvas / Zen Mode (Hide Both Bars) [Press \\]"}
          >
            {!isLeftSidebarOpen && !isRightSidebarOpen ? (
              <Minimize2 className="w-3.5 h-3.5 text-sky-500" />
            ) : (
              <Maximize2 className="w-3.5 h-3.5" />
            )}
          </button>
        )}
      </div>

      {/* Main Scaled & Panned Canvas Viewport */}
      <div
        className="absolute inset-0 origin-top-left transition-transform duration-75"
        style={{
          transform: `translate(${panOffset.x}px, ${panOffset.y}px) scale(${zoom})`
        }}
      >
        {/* SVG Layer for Wires and Smart Alignment Guides (Rendered in Background) */}
        <svg className="absolute inset-0 w-[5000px] h-[5000px] pointer-events-none overflow-visible z-10">
          <defs>
            <filter id="wire-glow" x="-20%" y="-20%" width="140%" height="140%">
              <feGaussianBlur stdDeviation="3" result="blur" />
              <feComposite in="SourceGraphic" in2="blur" operator="over" />
            </filter>
            <pattern id="grid-pattern-indicator" width={gridSize} height={gridSize} patternUnits="userSpaceOnUse">
              <circle cx={gridSize / 2} cy={gridSize / 2} r="1" fill="#0284c7" opacity="0.4" />
            </pattern>
          </defs>

          {/* Dynamic Smart Alignment Guides during component drag */}
          {alignmentGuides.horizontal.map((yCoord, idx) => (
            <g key={`h-guide-${idx}`}>
              <line
                x1={0}
                y1={yCoord}
                x2={4000}
                y2={yCoord}
                stroke="#38bdf8"
                strokeWidth="1.5"
                strokeDasharray="4 4"
                opacity="0.8"
              />
              <rect x={10} y={yCoord - 9} width={48} height={16} rx={3} fill="#0369a1" />
              <text x={34} y={yCoord + 3} fill="#ffffff" fontSize="9" fontWeight="bold" fontFamily="monospace" textAnchor="middle">
                Y: {Math.round(yCoord)}
              </text>
            </g>
          ))}

          {alignmentGuides.vertical.map((xCoord, idx) => (
            <g key={`v-guide-${idx}`}>
              <line
                x1={xCoord}
                y1={0}
                x2={xCoord}
                y2={4000}
                stroke="#38bdf8"
                strokeWidth="1.5"
                strokeDasharray="4 4"
                opacity="0.8"
              />
              <rect x={xCoord - 24} y={10} width={48} height={16} rx={3} fill="#0369a1" />
              <text x={xCoord} y={22} fill="#ffffff" fontSize="9" fontWeight="bold" fontFamily="monospace" textAnchor="middle">
                X: {Math.round(xCoord)}
              </text>
            </g>
          ))}
        </svg>

        {/* Placed Components Layer */}
        {components.map(comp => {
          const def = definitionsMap[comp.defId];
          if (!def) return null;
          const isSelected = selectedComponentIds.includes(comp.id) || selectedComponentId === comp.id;

          return (
            <div
              key={comp.id}
              tabIndex={0}
              role="group"
              aria-label={`${comp.name} component${isSelected ? ', selected' : ''}. Arrow keys move, R rotates, H and V mirror, Delete removes.${comp.defId === 'push-button' ? ' Hold Space to press.' : ''}`}
              onFocus={() => {
                // Focus follows mousedown on click: never let it undo a
                // Ctrl+click toggle or collapse a multi-selection.
                const last = lastMouseDownRef.current;
                if (last && last.id === comp.id && Date.now() - last.at < 500) return;
                if (selectedComponentIds.includes(comp.id)) return;
                onSelectComponent(comp.id); onSelectWire(null);
              }}
              onKeyDown={(e) => {
                if (comp.defId === 'push-button' && (e.key === ' ' || e.key === 'Enter')) {
                  e.preventDefault(); e.stopPropagation();
                  if (!e.repeat) { onUpdateComponentProperty?.(comp.id, 'isPressed', true); onUpdateComponentProperty?.(comp.id, 'sensorValue', 100); }
                } else if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); onSelectComponent(comp.id); }
              }}
              onKeyUp={(e) => {
                if (comp.defId === 'push-button' && (e.key === ' ' || e.key === 'Enter')) {
                  e.preventDefault(); e.stopPropagation();
                  onUpdateComponentProperty?.(comp.id, 'isPressed', false); onUpdateComponentProperty?.(comp.id, 'sensorValue', 0);
                }
              }}
              onMouseDown={(e) => handleComponentMouseDown(e, comp)}
              onContextMenu={(e) => handleContextMenu(e, 'component', comp.id)}
              className={cn(
                // No card/frame around the component: it sits on the canvas
                // as-is, pins protruding, wires leaving the pins directly.
                "absolute select-none group bg-transparent border-none shadow-none",
                // Layering: a breadboard is the bench surface, so it sits BEHIND
                // everything (z-[5], selected z-[6]). Every real component sits
                // in FRONT of the breadboard body, its hole hit-targets (z-30)
                // and the wires (z-25) at z-[32] (selected z-[33]) — clicking a
                // part placed on top of a breadboard grabs the part itself,
                // never a hole through it.
                isBreadboard(comp.defId)
                  ? (isSelected ? "outline outline-2 outline-[#ff5a00] outline-offset-4 z-[6]" : "z-[5]")
                  : (isSelected ? "outline outline-2 outline-[#ff5a00] outline-offset-4 z-[33]" : "z-[32]")
              )}
              style={{
                left: comp.x,
                top: comp.y,
                width: def.width,
                height: def.height,
                transform: componentCssTransform(comp)
              }}
            >
              {/* Realistic Visual SVG or Custom Image */}
              <ComponentSvgRenderer
                component={comp}
                definition={def}
                isSimulating={isSimulating}
                simulationValues={simulationValues}
                elementState={elementStates?.[comp.id]}
                avometerReadout={comp.defId === 'avometer-dmm' ? avometerReadouts?.[comp.id] : undefined}
                onAvometerModeChange={(newMode) => {
                  onUpdateComponentProperty?.(comp.id, 'mode', newMode);
                }}
                onKeypadPress={(key) => {
                  onUpdateComponentProperty?.(comp.id, 'pressedKey', key);
                  onUpdateComponentProperty?.(comp.id, 'pressCounter', Number(comp.properties?.pressCounter ?? 0) + 1);
                }}
              />
              {/* Potentiometer knob: drag in a circle on the canvas to
                  turn the wiper (click still selects the component). */}
              {comp.defId === 'potentiometer' && (
                <div
                  tabIndex={0}
                  role="slider" aria-label="Potentiometer knob on canvas"
                  aria-valuemin={0} aria-valuemax={1023}
                  aria-valuenow={Number(comp.properties?.sensorValue ?? comp.properties?.currentValue ?? 512)}
                  onKeyDown={(e) => {
                    const cur = Number(comp.properties?.sensorValue ?? comp.properties?.currentValue ?? 512);
                    const step = e.shiftKey ? 50 : 10;
                    let next: number | null = null;
                    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') next = Math.min(1023, cur + step);
                    else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') next = Math.max(0, cur - step);
                    else if (e.key === 'Home') next = 0;
                    else if (e.key === 'End') next = 1023;
                    if (next !== null) { e.preventDefault(); e.stopPropagation(); onSelectComponent(comp.id); onUpdateComponentProperty?.(comp.id, 'sensorValue', next); onUpdateComponentProperty?.(comp.id, 'currentValue', next); }
                  }}
                  title="Drag in a circle to turn the knob"
                  className="absolute rounded-full cursor-grab active:cursor-grabbing touch-none z-30"
                  style={{ left: 45 - 24, top: 42 - 24, width: 48, height: 48 }}
                  onMouseDown={(e) => {
                    e.stopPropagation();
                    onSelectComponent(comp.id);
                    const el = e.currentTarget as HTMLDivElement;
                    const rect = el.getBoundingClientRect();
                    const cx = rect.left + rect.width / 2, cy = rect.top + rect.height / 2;
                    const apply = (clientX: number, clientY: number) => {
                      let deg = Math.atan2(clientX - cx, -(clientY - cy)) * 180 / Math.PI;
                      deg = Math.min(135, Math.max(-135, deg));
                      const v = Math.round(((deg + 135) / 270) * 1023);
                      onUpdateComponentProperty?.(comp.id, 'sensorValue', v);
                      onUpdateComponentProperty?.(comp.id, 'currentValue', v);
                    };
                    apply(e.clientX, e.clientY);
                    const move = (ev: MouseEvent) => apply(ev.clientX, ev.clientY);
                    const up = () => {
                      window.removeEventListener('mousemove', move);
                      window.removeEventListener('mouseup', up);
                    };
                    window.addEventListener('mousemove', move);
                    window.addEventListener('mouseup', up);
                  }}
                />
              )}

            </div>
          );
        })}
        {/* 3. Foreground SVG Layer for Wires, Waypoint Handles, and Live Routing (Rendered ABOVE components, z-25) */}
        <svg className="absolute inset-0 w-[5000px] h-[5000px] pointer-events-none overflow-visible z-25">
          {/* Render All Existing Circuit Wires */}
          {wires.map(wire => {
            const start = getPinAbsoluteCoords(wire.fromComponentId, wire.fromPinId);
            const end = getPinAbsoluteCoords(wire.toComponentId, wire.toPinId);
            const isSelected = selectedWireId === wire.id;
            const style = wire.routingStyle || wireRoutingMode;
            const waypoints = wire.waypoints || [];
            const pathData = getWirePathData(start, end, style, gridSize, waypoints);
            const allPoints = [start, ...waypoints, end];
            const liveWire = wireStates?.[wire.id];
            const liveCurrentMa = liveWire ? Math.abs(liveWire.currentAmps) * 1000 : 0;
            const hasCurrent = isSimulating && liveCurrentMa > 0.2;

            return (
              <g key={wire.id} className="cursor-pointer group">
                {/* Wide invisible hit area (click to select, double click inserts bend at cursor) */}
                <path
                  d={pathData}
                  fill="none"
                  stroke="transparent"
                  strokeWidth="16"
                  className="pointer-events-auto"
                  onClick={(e) => handleWireClick(e, wire)}
                  onDoubleClick={(e) => handleWireDoubleClick(e, wire)}
                  onContextMenu={(e) => handleContextMenu(e, 'wire', wire.id)}
                />

                {/* Outer selection glow */}
                {isSelected && (
                  <path
                    d={pathData}
                    fill="none"
                    stroke="#38bdf8"
                    strokeWidth="8"
                    opacity="0.8"
                    strokeLinecap="round"
                    filter="url(#wire-glow)"
                    className="pointer-events-none"
                  />
                )}

                {/* Primary Wire Body (Rendered visibly on top of components with realistic depth shadow) */}
                <path
                  d={pathData}
                  fill="none"
                  stroke={wire.color || '#3b82f6'}
                  strokeWidth={isSelected ? '4.8' : '3.6'}
                  strokeLinecap="round"
                  className="pointer-events-auto transition-all duration-150 group-hover:stroke-[5px]"
                  style={{ filter: isWhite ? "drop-shadow(0 1px 2px rgba(0,0,0,0.12))" : "drop-shadow(0 1px 3px rgba(0,0,0,0.5))" }}
                  onClick={(e) => handleWireClick(e, wire)}
                  onDoubleClick={(e) => handleWireDoubleClick(e, wire)}
                  onContextMenu={(e) => handleContextMenu(e, 'wire', wire.id)}
                />

                {/* Animated electron current flow — only when real current flows */}
                {hasCurrent && (
                  <title>{`${liveWire!.voltage.toFixed(2)}V · ${liveCurrentMa >= 1000 ? (liveCurrentMa / 1000).toFixed(2) + 'A' : liveCurrentMa.toFixed(1) + 'mA'}`}</title>
                )}
                {hasCurrent && (
                  <>
                    {isWhite && (
                      <path
                        d={pathData}
                        fill="none"
                        stroke="#0f172a"
                        strokeWidth="3.4"
                        strokeDasharray="6 14"
                        strokeLinecap="round"
                        className="animate-[dash_1s_linear_infinite] opacity-40 pointer-events-none"
                      />
                    )}
                    <path
                      d={pathData}
                      fill="none"
                      stroke={isWhite ? "#0284c7" : "#ffffff"}
                      strokeWidth="2.2"
                      strokeDasharray="6 14"
                      strokeLinecap="round"
                      className="animate-[dash_1s_linear_infinite] opacity-90 pointer-events-none"
                    />
                  </>
                )}

                {/* Terminus End Caps on Pins */}
                <circle cx={start.x} cy={start.y} r="3.5" fill={wire.color || '#3b82f6'} stroke={isWhite ? "#ffffff" : "#0f172a"} strokeWidth="1" className="pointer-events-none" />
                <circle cx={end.x} cy={end.y} r="3.5" fill={wire.color || '#3b82f6'} stroke={isWhite ? "#ffffff" : "#0f172a"} strokeWidth="1" className="pointer-events-none" />

                {/* Interactive Draggable Waypoint (Bend) Handles on Selected Wire */}
                {isSelected && waypoints.map((wp, idx) => (
                  <g key={`wp-handle-${idx}`} className="cursor-move pointer-events-auto group/handle">
                    <circle
                      cx={wp.x}
                      cy={wp.y}
                      r="10"
                      fill="rgba(56, 189, 248, 0.25)"
                      className="animate-pulse"
                    />
                    <circle
                      cx={wp.x}
                      cy={wp.y}
                      r="6.5"
                      fill="#ffffff"
                      stroke={wire.color || "#0284c7"}
                      strokeWidth="2.5"
                      className="hover:scale-125 transition-transform drop-shadow-md"
                      onMouseDown={(e) => {
                        e.stopPropagation();
                        setDraggingWaypoint({ wireId: wire.id, waypointIndex: idx });
                      }}
                      onDoubleClick={(e) => {
                        e.stopPropagation();
                        if (onUpdateWireWaypoints) {
                          const updated = waypoints.filter((_, i) => i !== idx);
                          onUpdateWireWaypoints(wire.id, updated);
                        }
                      }}
                    />
                    <title>Drag to bend wire · Double-click to remove bend</title>
                  </g>
                ))}

                {/* Midpoint '+' Insertion Handles on each segment of Selected Wire */}
                {isSelected && allPoints.slice(0, -1).map((p1, idx) => {
                  const p2 = allPoints[idx + 1];
                  const midX = (p1.x + p2.x) / 2;
                  const midY = (p1.y + p2.y) / 2;
                  return (
                    <g
                      key={`midpoint-${idx}`}
                      className="cursor-pointer pointer-events-auto group/mid"
                      onMouseDown={(e) => {
                        e.stopPropagation();
                        const snappedMid = snapToGrid
                          ? { x: Math.round(midX / gridSize) * gridSize, y: Math.round(midY / gridSize) * gridSize }
                          : { x: midX, y: midY };
                        const newWaypoints = [...waypoints];
                        newWaypoints.splice(idx, 0, snappedMid);
                        if (onUpdateWireWaypoints) {
                          onUpdateWireWaypoints(wire.id, newWaypoints);
                        }
                        setDraggingWaypoint({ wireId: wire.id, waypointIndex: idx });
                      }}
                    >
                      <circle
                        cx={midX}
                        cy={midY}
                        r="5.5"
                        fill={isWhite ? "#0284c7" : "#38bdf8"}
                        fillOpacity="0.8"
                        stroke="#ffffff"
                        strokeWidth="1.5"
                        className="transition-all hover:scale-130 group-hover/mid:fill-opacity-100 drop-shadow-xs"
                      />
                      <line x1={midX - 2.5} y1={midY} x2={midX + 2.5} y2={midY} stroke="#ffffff" strokeWidth="1.2" />
                      <line x1={midX} y1={midY - 2.5} x2={midX} y2={midY + 2.5} stroke="#ffffff" strokeWidth="1.2" />
                      <title>Click or drag to add a bend point here</title>
                    </g>
                  );
                })}
              </g>
            );
          })}

          {/* Live Drawing Wire (Cursor Follower with Grid / Magnetic Snap and Bends) */}
          {activeWiringOrigin && (
            <g className="pointer-events-none">
              {(() => {
                const start = { x: activeWiringOrigin.startX, y: activeWiringOrigin.startY };
                const end = activeWireEndpoint;
                const pathData = getWirePathData(start, end, wireRoutingMode, gridSize, activeWiringWaypoints);

                return (
                  <>
                    {/* Live wire path */}
                    <path
                      d={pathData}
                      fill="none"
                      stroke="#38bdf8"
                      strokeWidth="3.5"
                      strokeDasharray="6 4"
                      strokeLinecap="round"
                      className="animate-pulse"
                    />

                    {/* All placed intermediate bend points so far */}
                    {activeWiringWaypoints.map((wp, idx) => (
                      <g key={`live-wp-${idx}`}>
                        <circle
                          cx={wp.x}
                          cy={wp.y}
                          r="6"
                          fill="#0284c7"
                          stroke="#ffffff"
                          strokeWidth="2"
                        />
                        <rect
                          x={wp.x - 24}
                          y={wp.y - 24}
                          width={48}
                          height={16}
                          rx={3}
                          fill="#0369a1"
                          opacity="0.9"
                        />
                        <text
                          x={wp.x}
                          y={wp.y - 13}
                          fill="#ffffff"
                          fontSize="9"
                          fontWeight="bold"
                          fontFamily="monospace"
                          textAnchor="middle"
                        >
                          Bend #{idx + 1}
                        </text>
                      </g>
                    ))}

                    {/* Snap target cursor marker */}
                    <circle 
                      cx={end.x} 
                      cy={end.y} 
                      r={magnetSnappedPin ? "8" : "5"} 
                      fill={magnetSnappedPin ? "#22c55e" : "#38bdf8"} 
                      className={magnetSnappedPin ? "ring-4 ring-emerald-400 animate-pulse" : "animate-ping"} 
                    />

                    {/* Snapping Crosshair if snapped to grid in open space */}
                    {snapToGrid && !magnetSnappedPin && (
                      <g opacity="0.6">
                        <line x1={end.x - 12} y1={end.y} x2={end.x + 12} y2={end.y} stroke="#38bdf8" strokeWidth="1" />
                        <line x1={end.x} y1={end.y - 12} x2={end.x} y2={end.y + 12} stroke="#38bdf8" strokeWidth="1" />
                      </g>
                    )}

                    {/* Magnetic Snap Tooltip if near a pin */}
                    {magnetSnappedPin && (
                      <g>
                        <rect
                          x={end.x + 12}
                          y={end.y - 24}
                          width={140}
                          height={20}
                          rx={4}
                          fill="#0f172a"
                          stroke="#22c55e"
                          strokeWidth="1.5"
                        />
                        <text
                          x={end.x + 18}
                          y={end.y - 10}
                          fill="#4ade80"
                          fontSize="10"
                          fontFamily="monospace"
                          fontWeight="bold"
                        >
                          Snap: {magnetSnappedPin.pinName}
                        </text>
                      </g>
                    )}
                  </>
                );
              })()}
            </g>
          )}
        </svg>

        {/* Pin hit layer ABOVE the wires (z-[35]): a wire crossing a hole
            must never block clicking that hole/pin */}
        {components.map(comp => {
          const def = definitionsMap[comp.defId];
          if (!def) return null;
          return (
            <React.Fragment key={`pins-${comp.id}`}>
              {/* Interactive Pin Connection Dots / Terminals with Magnetic Highlight */}
              {def.pins.map(pin => {
                const isHovered = hoveredPin?.compId === comp.id && hoveredPin?.pinId === pin.id;
                const isOrigin = activeWiringOrigin?.compId === comp.id && activeWiringOrigin?.pinId === pin.id;
                const isMagnetLocked = magnetSnappedPin?.compId === comp.id && magnetSnappedPin?.pinId === pin.id;

                // Pin marker is a thin ring around the real hole/leg so the
                // wire visibly enters the hole itself, not a coloured dot.
                const pinColorMap: Record<string, string> = {
                  power: 'border-red-500',
                  gnd: 'border-slate-700',
                  digital: 'border-sky-500',
                  analog: 'border-emerald-500',
                  signal: 'border-amber-500'
                };

                if (isBreadboard(comp.defId)) {
                  return (
                    <div
                      key={`${comp.id}:${pin.id}`}
                      onMouseDown={(e) => handlePinMouseDown(e, comp.id, pin)}
                      onMouseUp={(e) => handlePinMouseUp(e, comp.id, pin)}
                      onMouseEnter={() => setHoveredPin({ compId: comp.id, pinId: pin.id })}
                      onMouseLeave={() => setHoveredPin(null)}
                      className={cn(
                        "absolute -translate-x-1/2 -translate-y-1/2 w-[9px] h-[11px] rounded-full cursor-pointer z-30 border-2 border-transparent",
                        isMagnetLocked ? "border-emerald-500 bg-emerald-400/40 scale-150" :
                        isHovered || isOrigin ? "border-sky-500 bg-sky-400/30 scale-125" : "hover:border-sky-400"
                      )}
                      style={{ left: comp.x + transformLocalPoint(pin.x, pin.y, def.width, def.height, comp).x, top: comp.y + transformLocalPoint(pin.x, pin.y, def.width, def.height, comp).y }}
                      title={`${pin.name} — click to wire`} aria-label={`${comp.name} hole ${pin.name}`} role="button"
                    />
                  );
                }
                return (
                  <div
                    key={`${comp.id}:${pin.id}`}
                    tabIndex={0}
                    role="button"
                    aria-label={`${comp.name} pin ${pin.label || pin.name}, ${pin.type}. Press Enter to ${activeWiringOrigin ? 'connect wire here' : 'start a wire'}.`}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault(); e.stopPropagation();
                        handlePinMouseDown({ stopPropagation: () => {} } as React.MouseEvent, comp.id, pin);
                      }
                    }}
                    onMouseDown={(e) => handlePinMouseDown(e, comp.id, pin)}
                    onMouseUp={(e) => handlePinMouseUp(e, comp.id, pin)}
                    onMouseEnter={() => setHoveredPin({ compId: comp.id, pinId: pin.id })}
                    onMouseLeave={() => setHoveredPin(null)}
                    className={cn(
                      "absolute -translate-x-1/2 -translate-y-1/2 rounded-full cursor-pointer z-[35] transition-transform group/pin",
                      pinColorMap[pin.type] || 'bg-sky-400 border-sky-600',
                      isMagnetLocked ? "w-5 h-5 scale-150 ring-4 ring-emerald-400 bg-emerald-400/30 animate-pulse border-2" :
                      isHovered || isOrigin ? "w-4 h-4 scale-125 ring-4 ring-sky-400/50 bg-sky-400/20 border-2" : "w-3 h-3 hover:scale-150 border-2 bg-transparent"
                    )}
                    style={{
                      left: comp.x + transformLocalPoint(pin.x, pin.y, def.width, def.height, comp).x,
                      top: comp.y + transformLocalPoint(pin.x, pin.y, def.width, def.height, comp).y
                    }}
                    title={`${pin.name} (${pin.type.toUpperCase()})`}
                  >
                    {/* Pin Label Tooltip on Hover */}
                    <div className="hidden group-hover/pin:flex absolute -bottom-7 left-1/2 -translate-x-1/2 whitespace-nowrap bg-slate-900/95 text-white text-[9px] font-mono font-semibold px-1.5 py-0.5 rounded border border-slate-700 shadow-xl pointer-events-none z-50">
                      {pin.label || pin.name}
                    </div>
                  </div>
                );
              })}
            </React.Fragment>
          );
        })}

        {/* Selected-component panels layer: always in front of the wires,
            never covered by them, and never rotated/mirrored with the part */}
        {components.filter(c => c.id === selectedComponentId).map(comp => {
          const def = definitionsMap[comp.defId];
          if (!def) return null;
          const isSelected = true;
          return (
            <div key={`panel-${comp.id}`} className="absolute z-40 pointer-events-none"
              style={{ left: comp.x, top: comp.y, width: def.width, height: def.height }}>
              {/* Floating Action Badge on Selected Component */}
              {isSelected && (
                <div 
                  className={cn(
                    "absolute -top-9 left-0 flex items-center gap-1.5 border rounded-lg px-2 py-1 shadow-lg pointer-events-auto z-30 transition-colors whitespace-nowrap",
                    isWhite 
                      ? "bg-white border-slate-300 text-slate-800 shadow-slate-200" 
                      : "bg-slate-900 border-slate-700 text-slate-100 shadow-black"
                  )}
                  onClick={(e) => e.stopPropagation()}
                >
                  <span className={cn("text-[10px] font-bold truncate max-w-[160px]", isWhite ? "text-sky-600" : "text-sky-400")}>
                    {selectedComponentIds.length > 1 ? `${selectedComponentIds.length} selected` : comp.name}
                  </span>
                  <span className={cn("text-[9px] font-mono", isWhite ? "text-slate-400" : "text-slate-500")}>
                    ({Math.round(comp.x)}, {Math.round(comp.y)})
                  </span>
                  <button aria-label="Rotate 90 degrees (Press R)"
                    onClick={() => onRotateComponent(comp.id)}
                    className={cn(
                      "p-1 rounded transition-colors",
                      isWhite ? "hover:bg-slate-100 text-slate-600 hover:text-slate-900" : "hover:bg-slate-800 text-slate-400 hover:text-white"
                    )}
                    title="Rotate 90 degrees (Press R)"
                  >
                    <RotateCw className="w-3 h-3" />
                  </button>
                  <button aria-label="Mirror horizontally (Press H)"
                    onClick={() => onMirrorComponent?.(comp.id, 'x')}
                    className={cn(
                      "p-1 rounded transition-colors",
                      comp.mirrorX ? "bg-sky-500/25 text-sky-500" : (isWhite ? "hover:bg-slate-100 text-slate-600 hover:text-slate-900" : "hover:bg-slate-800 text-slate-400 hover:text-white")
                    )}
                    title="Mirror horizontally (Press H)"
                  >
                    <FlipHorizontal2 className="w-3 h-3" />
                  </button>
                  <button aria-label="Mirror vertically (Press V)"
                    onClick={() => onMirrorComponent?.(comp.id, 'y')}
                    className={cn(
                      "p-1 rounded transition-colors",
                      comp.mirrorY ? "bg-sky-500/25 text-sky-500" : (isWhite ? "hover:bg-slate-100 text-slate-600 hover:text-slate-900" : "hover:bg-slate-800 text-slate-400 hover:text-white")
                    )}
                    title="Mirror vertically (Press V)"
                  >
                    <FlipVertical2 className="w-3 h-3" />
                  </button>
                  <button aria-label={selectedComponentIds.length > 1 ? `Delete ${selectedComponentIds.length} selected components (Press Del or Backspace)` : "Delete Component (Press Del or Backspace)"}
                    onClick={() => onDeleteComponent(comp.id)}
                    className="p-1 hover:bg-rose-500/20 rounded text-rose-400"
                    title="Delete Component (Press Del or Backspace)"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              )}

              {/* Dynamic Interactive Sensor Simulation Control Overlay on Canvas */}
              {(() => {
                const sensorCtrl = comp.properties?.sensorControl || 
                  comp.properties?.behavior?.sensorControl || 
                  def.defaultProperties?.sensorControl || 
                  def.defaultProperties?.behavior?.sensorControl;

                if (comp.defId === 'push-button') return null; // a button is just pressed, no panel
                // Potentiometer: the quick-controls panel owns value +
                // position; this slider panel used to render in the exact
                // same spot underneath it, so the position slider was
                // covered and unreachable.
                if (comp.defId === 'potentiometer') return null;
                if (!sensorCtrl || !sensorCtrl.enabled) return null;
                // Show only when selected, so controls never cover the component
                if (!isSelected) return null;

                return (
                  <InteractiveSensorControlWidget
                    componentId={comp.id}
                    componentName={comp.name}
                    controlConfig={sensorCtrl}
                    currentValue={comp.properties?.sensorValue}
                    onUpdateValue={(newVal) => onUpdateComponentProperty?.(comp.id, 'sensorValue', newVal)}
                    secondaryValue={sensorCtrl.secondarySliderConfig
                      ? comp.properties?.[sensorCtrl.secondarySliderConfig.propertyKey]
                      : undefined}
                    onUpdateSecondaryValue={sensorCtrl.secondarySliderConfig
                      ? (newVal) => onUpdateComponentProperty?.(comp.id, sensorCtrl.secondarySliderConfig.propertyKey, newVal)
                      : undefined}
                    extraValues={Object.fromEntries((sensorCtrl.extraSliders || []).map((c: any) => [c.propertyKey, comp.properties?.[c.propertyKey]]))}
                    onUpdateExtraValue={(key, newVal) => onUpdateComponentProperty?.(comp.id, key, newVal)}
                    toggleValue={sensorCtrl.toggleProperty ? Boolean(comp.properties?.[sensorCtrl.toggleProperty.propertyKey]) : undefined}
                    onUpdateToggleValue={sensorCtrl.toggleProperty
                      ? (newVal) => onUpdateComponentProperty?.(comp.id, sensorCtrl.toggleProperty.propertyKey, newVal)
                      : undefined}
                    variant="canvas-overlay"
                    isSimulating={isSimulating}
                    defId={comp.defId}
                    liveMetrics={elementStates?.[comp.id]?.customMetrics}
                  />
                );
              })()}

              {/* Quick controls beside the component: RFID cards/tap, DFPlayer
                  SD upload, LED colour, resistor/pot value — no sidebar hunt */}
              {isSelected && (
                <QuickControlsOverlay comp={comp} elementState={elementStates?.[comp.id]}
                  onUpdateComponentProperty={onUpdateComponentProperty} />
              )}

            </div>
          );
        })}
      </div>

      {/* Floating Wire Settings Toolbar (Colors + 90° / Curved Routing + Bending Controls) */}
      {selectedWire && wireColorPickerPos && (
        <div
          className="fixed z-50 bg-slate-900/95 border border-slate-700 rounded-xl p-2 shadow-2xl flex items-center gap-2 backdrop-blur-md animate-in fade-in zoom-in-95 duration-150"
          style={{
            left: Math.min(window.innerWidth - 380, Math.max(20, wireColorPickerPos.x)),
            top: Math.max(60, wireColorPickerPos.y)
          }}
          onClick={(e) => e.stopPropagation()}
        >
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 px-0.5">
            Wire:
          </span>

          {/* Color Palettes */}
          {WIRE_COLOR_PRESETS.map((colorOption, idx) => (
            <button aria-label={`${colorOption.label} - ${colorOption.recommendedFor} (Press ${idx + 1})`}
              key={colorOption.name}
              aria-pressed={selectedWire.color === colorOption.hex}
              onClick={() => onUpdateWireColor(selectedWire.id, colorOption.hex)}
              className={cn(
                "w-5 h-5 rounded-full border border-slate-700 hover:scale-125 transition-transform flex items-center justify-center shadow-sm",
                selectedWire.color === colorOption.hex && "ring-2 ring-white scale-110"
              )}
              style={{ backgroundColor: colorOption.hex }}
              title={`${colorOption.label} - ${colorOption.recommendedFor} (Press ${idx + 1})`}
            />
          ))}

          <div className="w-px h-4 bg-slate-800 mx-0.5" />

          {/* Routing Style Switcher for this specific wire */}
          {onUpdateWireRouting && (
            <div className="flex items-center bg-slate-950 rounded-lg p-0.5 border border-slate-800 text-[10px]">
              <button aria-label="90° Orthogonal Manhattan Grid Route (Press M to toggle)"
                onClick={() => onUpdateWireRouting(selectedWire.id, 'orthogonal')}
                className={cn(
                  "px-1.5 py-0.5 rounded font-medium",
                  (selectedWire.routingStyle || wireRoutingMode) === 'orthogonal'
                    ? "bg-sky-500 text-white font-bold"
                    : "text-slate-400 hover:text-white"
                )}
                title="90° Orthogonal Manhattan Grid Route (Press M to toggle)"
              >
                90°
              </button>
              <button aria-label="Curved Flexible Jumper (Press M to toggle)"
                onClick={() => onUpdateWireRouting(selectedWire.id, 'curved')}
                className={cn(
                  "px-1.5 py-0.5 rounded font-medium",
                  (selectedWire.routingStyle || wireRoutingMode) === 'curved'
                    ? "bg-sky-500 text-white font-bold"
                    : "text-slate-400 hover:text-white"
                )}
                title="Curved Flexible Jumper (Press M to toggle)"
              >
                Curve
              </button>
            </div>
          )}

          {/* Wire Bending Actions */}
          {onUpdateWireWaypoints && (
            <button aria-label="Add a bend point in the middle of this wire (or double-click wire / drag '+' handle)"
              onClick={() => {
                const start = getPinAbsoluteCoords(selectedWire.fromComponentId, selectedWire.fromPinId);
                const end = getPinAbsoluteCoords(selectedWire.toComponentId, selectedWire.toPinId);
                const mid = {
                  x: Math.round(((start.x + end.x) / 2) / gridSize) * gridSize,
                  y: Math.round(((start.y + end.y) / 2) / gridSize) * gridSize
                };
                const current = selectedWire.waypoints || [];
                onUpdateWireWaypoints(selectedWire.id, [...current, mid]);
              }}
              className="px-2 py-0.5 rounded text-[10px] font-semibold bg-sky-500/20 hover:bg-sky-500/30 text-sky-300 border border-sky-500/40 transition-colors flex items-center gap-1"
              title="Add a bend point in the middle of this wire (or double-click wire / drag '+' handle)"
            >
              <Plus className="w-3 h-3" />
              <span>Add Bend</span>
            </button>
          )}

          {selectedWire.waypoints && selectedWire.waypoints.length > 0 && onUpdateWireWaypoints && (
            <button aria-label="Straighten wire and remove all custom bend points"
              onClick={() => onUpdateWireWaypoints(selectedWire.id, [])}
              className="px-1.5 py-0.5 rounded text-[10px] font-medium bg-slate-800 hover:bg-slate-700 text-amber-400 hover:text-amber-300 border border-slate-700 transition-colors"
              title="Straighten wire and remove all custom bend points"
            >
              Straighten
            </button>
          )}

          <button aria-label="Delete Wire (Press Del or Backspace)"
            onClick={() => {
              onDeleteWire(selectedWire.id);
              onSelectWire(null);
              setWireColorPickerPos(null);
            }}
            className="p-1 rounded text-rose-400 hover:bg-rose-500/20 hover:text-rose-300 transition-colors"
            title="Delete Wire (Press Del or Backspace)"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>

          <button
            onClick={() => setWireColorPickerPos(null)}
            className="p-1 rounded text-slate-500 hover:text-white"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Right-Click Context Menu */}
      {contextMenu && (
        <div
          className="fixed z-50 bg-slate-900 border border-slate-700 rounded-xl py-1.5 px-1 shadow-2xl min-w-[160px] text-xs text-slate-200"
          style={{ left: contextMenu.x, top: contextMenu.y }}
          onClick={(e) => e.stopPropagation()}
        >
          {contextMenu.type === 'component' ? (
            <>
              <button
                onClick={() => {
                  onRotateComponent(contextMenu.targetId);
                  setContextMenu(null);
                }}
                className="w-full flex items-center gap-2 px-3 py-1.5 rounded-lg hover:bg-slate-800 text-left"
              >
                <RotateCw className="w-3.5 h-3.5 text-sky-400" />
                <span>Rotate 90°</span>
              </button>
              <button
                onClick={() => { onMirrorComponent?.(contextMenu.targetId, 'x'); setContextMenu(null); }}
                className="w-full flex items-center gap-2 px-3 py-1.5 rounded-lg hover:bg-slate-800 text-left"
              >
                <FlipHorizontal2 className="w-3.5 h-3.5 text-sky-400" />
                <span>Mirror Horizontal</span>
              </button>
              <button
                onClick={() => { onMirrorComponent?.(contextMenu.targetId, 'y'); setContextMenu(null); }}
                className="w-full flex items-center gap-2 px-3 py-1.5 rounded-lg hover:bg-slate-800 text-left"
              >
                <FlipVertical2 className="w-3.5 h-3.5 text-sky-400" />
                <span>Mirror Vertical</span>
              </button>
              <button
                onClick={() => {
                  onDeleteComponent(contextMenu.targetId);
                  setContextMenu(null);
                }}
                className="w-full flex items-center gap-2 px-3 py-1.5 rounded-lg hover:bg-rose-500/20 text-rose-400 text-left"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete Component</span>
              </button>
            </>
          ) : (
            <>
              {(() => {
                const targetWire = wires.find(w => w.id === contextMenu.targetId);
                const hasWaypoints = targetWire?.waypoints && targetWire.waypoints.length > 0;
                return (
                  <>
                    <button
                      onClick={() => {
                        const canvasPos = screenToCanvasCoords(contextMenu.x, contextMenu.y);
                        const pt = snapToGrid 
                          ? { x: Math.round(canvasPos.x / gridSize) * gridSize, y: Math.round(canvasPos.y / gridSize) * gridSize }
                          : canvasPos;
                        if (targetWire && onUpdateWireWaypoints) {
                          onUpdateWireWaypoints(targetWire.id, [...(targetWire.waypoints || []), pt]);
                        }
                        setContextMenu(null);
                      }}
                      className="w-full flex items-center gap-2 px-3 py-1.5 rounded-lg hover:bg-slate-800 text-left text-sky-400 font-medium"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add Bend Point Here</span>
                    </button>

                    {hasWaypoints && onUpdateWireWaypoints && (
                      <button
                        onClick={() => {
                          if (targetWire) {
                            onUpdateWireWaypoints(targetWire.id, []);
                          }
                          setContextMenu(null);
                        }}
                        className="w-full flex items-center gap-2 px-3 py-1.5 rounded-lg hover:bg-slate-800 text-left text-amber-400"
                      >
                        <CornerDownRight className="w-3.5 h-3.5" />
                        <span>Straighten Wire</span>
                      </button>
                    )}

                    <button
                      onClick={() => {
                        if (targetWire && onUpdateWireRouting) {
                          const next = (targetWire.routingStyle || wireRoutingMode) === 'orthogonal' ? 'curved' : 'orthogonal';
                          onUpdateWireRouting(targetWire.id, next);
                        }
                        setContextMenu(null);
                      }}
                      className="w-full flex items-center gap-2 px-3 py-1.5 rounded-lg hover:bg-slate-800 text-left text-slate-300"
                    >
                      <Spline className="w-3.5 h-3.5 text-indigo-400" />
                      <span>Switch to {(targetWire?.routingStyle || wireRoutingMode) === 'orthogonal' ? 'Curved' : '90° Manhattan'}</span>
                    </button>

                    <div className="w-full h-px bg-slate-800 my-1" />
                    <div className="px-3 py-1 text-[10px] font-bold text-slate-500 uppercase">Change Color</div>
                    <div className="grid grid-cols-4 gap-1 px-2 py-1">
                      {WIRE_COLOR_PRESETS.slice(0, 4).map(c => (
                        <button aria-label={c.label}
                          key={c.name}
                          onClick={() => {
                            onUpdateWireColor(contextMenu.targetId, c.hex);
                            setContextMenu(null);
                          }}
                          className="w-5 h-5 rounded-full border border-slate-700 hover:scale-110"
                          style={{ backgroundColor: c.hex }}
                          title={c.label}
                        />
                      ))}
                    </div>
                    <div className="w-full h-px bg-slate-800 my-1" />
                    <button
                      onClick={() => {
                        onDeleteWire(contextMenu.targetId);
                        setContextMenu(null);
                      }}
                      className="w-full flex items-center gap-2 px-3 py-1.5 rounded-lg hover:bg-rose-500/20 text-rose-400 text-left"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete Wire</span>
                    </button>
                  </>
                );
              })()}
            </>
          )}
        </div>
      )}

      {/* Bottom Right: Live Cursor Grid Coordinate Readout */}
      <div className={cn(
        "absolute bottom-3 right-4 z-10 pointer-events-none flex items-center gap-2 backdrop-blur-md px-2.5 py-1 rounded-lg text-[10px] font-mono shadow-md transition-colors",
        isWhite 
          ? "bg-white/95 text-slate-600 border border-slate-200/90 shadow-slate-200/50" 
          : "bg-slate-900/80 text-slate-400 border border-slate-800/80"
      )}>
        <Crosshair className={cn("w-3 h-3", isWhite ? "text-sky-600" : "text-sky-400")} />
        <span>X: {Math.round(currentCursorPos.x)} · Y: {Math.round(currentCursorPos.y)}</span>
        <span className={isWhite ? "text-slate-300" : "text-slate-600"}>|</span>
        <span className={isWhite ? "text-sky-700 font-semibold" : "text-sky-400 font-semibold"}>
          Grid: {Math.round(currentCursorPos.x / gridSize)}, {Math.round(currentCursorPos.y / gridSize)}
        </span>
      </div>
    </div>
  );
};
