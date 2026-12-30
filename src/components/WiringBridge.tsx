import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { 
  POPULAR_COMPONENTS, 
  PopularComponent, 
  AIResult, 
  SavedProject, 
  CustomConnection, 
  ResistorItem, 
  ConnectionMode,
  ResistorValueCount,
  STANDARD_LED_COLORS
} from '../constants';
import { generateSchematicLocal, COMPONENT_RULES } from '../lib/selfProcessingEngine';
import { ComponentConfigModal } from './ComponentConfigModal';
import { StarterTemplatesModal } from './StarterTemplatesModal';
import ShareProjectModal from './ShareProjectModal';
import { STARTER_TEMPLATES, StarterTemplate } from '../templates/starterTemplates';
import { 
  Zap, CircleDot, RotateCw, Radio, Move, Thermometer, Plus, X, ArrowRight, 
  Sparkles, Loader2, MessageSquare, Code, Hash, Grid, Cpu, Sun, Eye, 
  Droplets, Palette, Volume2, Bell, Music, Gamepad2, Wind, Target, 
  Activity, Waves, ToggleRight, ClipboardList, Save, CheckCircle2, 
  Wifi, Sprout, Compass, RotateCcw, RefreshCw, Monitor, Keyboard, Settings2, Bluetooth,
  BookOpen, Cloud, Edit2, Trash2, PlusCircle, Check, Sliders, Layers, Plug, Cable,
  Download, Copy, FileCode, Terminal, HelpCircle, Bot, AlertTriangle, QrCode, Share2, Flame,
  ListOrdered, Wrench, GitCompare
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { cn } from '../lib/utils';
import Stopwatch from './Stopwatch';
import SequentialWiringWalkthrough from './SequentialWiringWalkthrough';
import TemperatureLedSimulator from './TemperatureLedSimulator';
import PinOutConfigSidebar from './PinOutConfigSidebar';
import BlockBasedCodingSection from './BlockBasedCodingSection';
import { buildDefaultRuleConfig } from '../lib/ruleCompiler';
import { UnifiedRuleConfig } from '../types/ruleEngine';
import DHT11WiringDiagnosticView, { DHT11_REFERENCE_CONFIG, DHT11PinConnectionState } from './DHT11WiringDiagnosticView';


const ICON_MAP: Record<string, any> = {
  Zap, CircleDot, RotateCw, Radio, Move, Thermometer, Hash, Grid, Cpu, 
  Sun, Eye, Droplets, Palette, Volume2, Bell, Music, Gamepad2, Wind, 
  Target, Activity, Waves, ToggleRight, Wifi, Sprout, Compass, 
  RotateCcw, RefreshCw, Monitor, Keyboard, Settings2, Bluetooth
};

const STANDARD_ARDUINO_PINS = [
  '5V', '3.3V', 'GND', 'VIN',
  'D2', 'D3', 'D4', 'D5', 'D6', 'D7',
  'D8', 'D9', 'D10', 'D11', 'D12', 'D13',
  'A0', 'A1', 'A2', 'A3', 'A4', 'A5'
];

const POPULAR_RESISTOR_PRESETS = [
  { value: '220Ω', label: '220Ω (LEDs)' },
  { value: '330Ω', label: '330Ω (Signals)' },
  { value: '1kΩ', label: '1kΩ (Protection)' },
  { value: '2.2kΩ', label: '2.2kΩ (Dividers)' },
  { value: '4.7kΩ', label: '4.7kΩ (DS18B20 1-Wire)' },
  { value: '10kΩ', label: '10kΩ (Pull-Up/Down)' },
  { value: '100kΩ', label: '100kΩ (High Z)' }
];

interface WiringBridgeProps {
  onSave: (project: SavedProject) => void;
  initialProject: SavedProject | null;
  onProjectChange: (project: SavedProject | null) => void;
}

export default function WiringBridge({ onSave, initialProject, onProjectChange }: WiringBridgeProps) {
  // Custom Builder State
  const [projectId, setProjectId] = useState<string>(() => initialProject?.id || Math.random().toString(36).substring(2, 11));
  // Id of the project/template already loaded into local state. Auto-save
  // echoes the same project back through initialProject; reloading it would
  // overwrite in-progress edits (and clear freshly burned code).
  const loadedProjectIdRef = useRef<string | null>(null);
  const [selectedPopularIds, setSelectedPopularIds] = useState<string[]>([]);
  const [intent, setIntent] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [aiResult, setAiResult] = useState<AIResult | null>(null);
  const [isSaved, setIsSaved] = useState(false);
  const [projectName, setProjectName] = useState('');

  // Multi-Resistor Configuration State (Count & Value of each)
  const [resistors, setResistors] = useState<ResistorItem[]>(() => {
    if (initialProject?.resistors && initialProject.resistors.length > 0) {
      return initialProject.resistors;
    }
    if (initialProject?.resistorValue) {
      return [{ id: 'R1', value: initialProject.resistorValue }];
    }
    return [{ id: 'R1', value: '220Ω' }];
  });

  // Multi-unit component count tracking
  const [componentCounts, setComponentCounts] = useState<Record<string, number>>(() => {
    if (initialProject?.componentCounts) return initialProject.componentCounts;
    return { led: 1, resistor: 1 };
  });

  // LED Colors tracking
  const [ledColors, setLedColors] = useState<string[]>(() => {
    if (initialProject?.ledColors && initialProject.ledColors.length > 0) return initialProject.ledColors;
    return ['Red'];
  });

  // Resistor Breakdown by Custom Value & Count
  const [resistorValueCounts, setResistorValueCounts] = useState<ResistorValueCount[]>(() => {
    if (initialProject?.resistorValueCounts && initialProject.resistorValueCounts.length > 0) {
      return initialProject.resistorValueCounts;
    }
    if (initialProject?.resistors && initialProject.resistors.length > 0) {
      const map: Record<string, number> = {};
      initialProject.resistors.forEach(r => {
        map[r.value] = (map[r.value] || 0) + 1;
      });
      return Object.entries(map).map(([val, cnt]) => ({
        value: val,
        count: cnt,
        label: val.includes('220') ? 'LED Current Limiter' : val.includes('4.7') ? 'DS18B20 1-Wire' : val.includes('10k') ? 'Pull-Up / LDR' : 'Custom Value'
      }));
    }
    return [{ value: '220Ω', count: 1, label: 'LED Current Limiter' }];
  });

  // Modal configuration state
  const [configuringComponentId, setConfiguringComponentId] = useState<string | null>(null);

  // Connection Routing State: Direct to Arduino vs Through Breadboard
  const [componentConnectionModes, setComponentConnectionModes] = useState<Record<string, ConnectionMode>>(() => {
    if (initialProject?.componentConnectionModes) {
      return initialProject.componentConnectionModes;
    }
    return {};
  });
  const [pendingRoutingComponentId, setPendingRoutingComponentId] = useState<string | null>(null);

  // Auto-Save State
  const [autoSaveStatus, setAutoSaveStatus] = useState<'idle' | 'saving' | 'saved'>('saved');
  const [lastSavedTime, setLastSavedTime] = useState<string | null>(null);
  const [autoSaveEnabled, setAutoSaveEnabled] = useState(true);
  const [draftRestoredBanner, setDraftRestoredBanner] = useState(false);
  const [showManualSimulator, setShowManualSimulator] = useState(false);
  const [isTemplatesModalOpen, setIsTemplatesModalOpen] = useState(false);
  const [isShareModalOpen, setIsShareModalOpen] = useState(false);
  const [templateNotification, setTemplateNotification] = useState<string | null>(null);

  // Helper to construct a clean snapshot of current project for URL / QR code sharing
  const getCurrentProjectSnapshot = (): SavedProject => {
    return {
      id: projectId,
      name: projectName.trim() || intent.slice(0, 30) || 'Custom STEAM Project',
      intent: intent.trim() || 'Custom STEAM Project',
      timestamp: Date.now(),
      selectedComponentIds: selectedPopularIds,
      result: aiResult || {
        connections: [],
        code: '',
        wires: [],
        sequentialGuides: []
      },
      resistors,
      componentConnectionModes,
      componentCounts,
      ledColors,
      resistorValueCounts,
      customPinOverrides
    };
  };

  // Assist Mode state: AI Assistant (Gemini) vs Self-Processing (Local Rule Engine)
  const [assistMode, setAssistMode] = useState<'ai' | 'self-processing'>(() => {
    const saved = localStorage.getItem('steam_assist_mode');
    return (saved === 'ai' || saved === 'self-processing') ? saved : 'ai';
  });

  useEffect(() => {
    localStorage.setItem('steam_assist_mode', assistMode);
  }, [assistMode]);

  const [customPinOverrides, setCustomPinOverrides] = useState<Record<string, Record<string, string>>>(() => initialProject?.customPinOverrides || {});
  const [isPinSidebarOpen, setIsPinSidebarOpen] = useState(false);
  const [ruleConfig, setRuleConfig] = useState<UnifiedRuleConfig>(() => 
    buildDefaultRuleConfig(
      initialProject?.selectedComponentIds || [],
      initialProject?.intent || '',
      initialProject?.ledColors || ['Red', 'Green', 'Blue'],
      initialProject?.componentCounts || {}
    )
  );

  // Load a Pre-Built Starter Template into the workspace
  const handleLoadStarterTemplate = (template: StarterTemplate) => {
    const newId = Math.random().toString(36).substring(2, 11);
    loadedProjectIdRef.current = newId;
    setProjectId(newId);
    // Drop the previous project's burned sketch/pins: burnedCode takes
    // precedence over the new template's generated code in the simulator,
    // so leaving it set kept running (and benching) the old project.
    setBurnedCode(null);
    setLastBurnedTime(null);
    setBurnFeedback(null);
    setCustomPinOverrides({});
    setDraftRestoredBanner(false);
    setProjectName(template.name);
    setIntent(template.intent);
    setSelectedPopularIds(template.selectedComponentIds);
    setComponentCounts(template.componentCounts || {});
    setLedColors(template.ledColors || ['Red']);
    setResistorValueCounts(template.resistorValueCounts || []);
    setResistors(template.resistors || []);
    setComponentConnectionModes(template.componentConnectionModes || {});

    const targetRuleConfig = buildDefaultRuleConfig(
      template.selectedComponentIds,
      template.intent,
      template.ledColors || ['Red'],
      template.componentCounts || {}
    );
    setRuleConfig(targetRuleConfig);

    const generatedCircuit = generateSchematicLocal(
      template.selectedComponentIds,
      template.intent,
      template.resistors || [],
      template.componentConnectionModes || {},
      template.componentCounts || {},
      template.ledColors || ['Red'],
      targetRuleConfig
    );

    setAiResult(generatedCircuit);
    setShowManualSimulator(true);
    setShowDht11Diagnostic(!!template.selectedComponentIds?.some(id => id.includes('dht11')));
    setIsSaved(true);
    setAutoSaveStatus('saved');
    setTemplateNotification(`Loaded "${template.name}" starter template!`);
    setIsTemplatesModalOpen(false);

    executeAutoSave(
      newId,
      template.name,
      template.intent,
      template.selectedComponentIds,
      generatedCircuit,
      template.resistors || [],
      template.componentConnectionModes || {},
      template.componentCounts,
      template.ledColors,
      template.resistorValueCounts
    );

    setTimeout(() => {
      setTemplateNotification(null);
    }, 4500);
  };


  const handleCompileRules = (
    customRuleConfig?: UnifiedRuleConfig, 
    pinOverrides?: Record<string, Record<string, string>>
  ) => {
    const configToUse = customRuleConfig || ruleConfig;
    const pinsToUse = pinOverrides || customPinOverrides;
    if (customRuleConfig) {
      setRuleConfig(customRuleConfig);
    }
    if (pinOverrides) {
      setCustomPinOverrides(pinOverrides);
    }
    let targetSelected = [...selectedPopularIds];
    if (targetSelected.length === 0) return;
    if (!targetSelected.includes('uno')) {
      targetSelected = ['uno', ...targetSelected];
      setSelectedPopularIds(targetSelected);
    }
    const targetCounts = { ...componentCounts };
    let targetLedColors = [...ledColors];
    const targetResistorValCounts = [...resistorValueCounts];
    
    // Resistors alignment
    const effLedCount = targetSelected.includes('led') ? (targetCounts['led'] || 1) : 0;
    if (effLedCount > 0) {
      if (!targetSelected.includes('resistor')) targetSelected.push('resistor');
      const ex220 = targetResistorValCounts.find(r => r.value === '220Ω');
      if (ex220) {
        ex220.count = Math.max(ex220.count, effLedCount);
      } else {
        targetResistorValCounts.push({ value: '220Ω', count: effLedCount, label: 'LED Current Limiter' });
      }
    }
    if (targetSelected.includes('ds18b20')) {
      if (!targetSelected.includes('resistor')) targetSelected.push('resistor');
      const has4k7 = targetResistorValCounts.some(r => r.value === '4.7kΩ' && r.count > 0);
      if (!has4k7) {
        targetResistorValCounts.push({ value: '4.7kΩ', count: 1, label: 'DS18B20 1-Wire Pull-Up' });
      }
    }

    const activeResistors = syncResistorsFromValueCounts(targetResistorValCounts);
    setResistorValueCounts(targetResistorValCounts);

    const refreshed = generateSchematicLocal(
      targetSelected,
      intent,
      activeResistors,
      componentConnectionModes,
      targetCounts,
      targetLedColors,
      configToUse,
      pinsToUse
    );
    setAiResult(refreshed);
    executeAutoSave(
      projectId,
      projectName || 'Hardware Circuit Project',
      intent,
      targetSelected,
      refreshed,
      activeResistors,
      componentConnectionModes,
      targetCounts,
      targetLedColors,
      targetResistorValCounts
    );
    setIsSaved(false);
  };

  // Burned Code Logic State for Hardware Simulation
  const [burnedCode, setBurnedCode] = useState<string | null>(null);
  const [lastBurnedTime, setLastBurnedTime] = useState<string | null>(null);
  const [burnFeedback, setBurnFeedback] = useState<string | null>(null);

  const handleBurnCodeToSimulator = (codeToBurn: string) => {
    setBurnedCode(codeToBurn);
    const now = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    setLastBurnedTime(now);

    if (aiResult) {
      const updated = { ...aiResult, code: codeToBurn };
      setAiResult(updated);
      executeAutoSave(
        projectId,
        projectName,
        intent,
        selectedPopularIds,
        updated,
        resistors,
        componentConnectionModes,
        componentCounts,
        ledColors,
        resistorValueCounts
      );
    } else {
      let targetSelected = [...selectedPopularIds];
      if (targetSelected.length === 0) {
        targetSelected = ['uno'];
      } else if (!targetSelected.includes('uno')) {
        targetSelected = ['uno', ...targetSelected];
      }
      const generated = generateSchematicLocal(
        targetSelected,
        intent,
        resistors,
        componentConnectionModes,
        componentCounts,
        ledColors,
        ruleConfig,
        customPinOverrides
      );
      const updated = { ...generated, code: codeToBurn };
      setAiResult(updated);
      executeAutoSave(
        projectId,
        projectName,
        intent,
        targetSelected,
        updated,
        resistors,
        componentConnectionModes,
        componentCounts,
        ledColors,
        resistorValueCounts
      );
    }

    setShowManualSimulator(true);
    setBurnFeedback(`⚡ Code burned into ATmega328P Flash memory at ${now}! Running on hardware simulation.`);
    setTimeout(() => {
      setBurnFeedback(null);
    }, 4500);

    setTimeout(() => {
      const simEl = document.getElementById('temperature-led-simulator');
      if (simEl) {
        simEl.scrollIntoView({ behavior: 'smooth' });
      }
    }, 250);
  };

  const isInitialMount = useRef(true);
  const debounceTimerRef = useRef<NodeJS.Timeout | null>(null);
  const lastSavedStateRef = useRef<string>('');

  // Sync flat resistors array whenever resistorValueCounts change
  const syncResistorsFromValueCounts = (counts: ResistorValueCount[]) => {
    const newResistors: ResistorItem[] = [];
    let rIdx = 1;
    counts.forEach(item => {
      for (let i = 0; i < item.count; i++) {
        newResistors.push({
          id: `R${rIdx++}`,
          value: item.value,
          label: item.label
        });
      }
    });
    const finalResistors = newResistors.length > 0 ? newResistors : [{ id: 'R1', value: '220Ω', label: 'Default' }];
    setResistors(finalResistors);
    return finalResistors;
  };

  const handleUpdateComponentCount = (compId: string, newCount: number) => {
    const safeCount = Math.max(1, Math.min(8, newCount));
    setComponentCounts(prev => ({
      ...prev,
      [compId]: safeCount
    }));

    if (compId === 'led') {
      setLedColors(prev => {
        if (safeCount > prev.length) {
          const palette = ['Red', 'Green', 'Blue', 'Yellow', 'White', 'Orange'];
          const next = [...prev];
          for (let i = prev.length; i < safeCount; i++) {
            next.push(palette[i % palette.length]);
          }
          return next;
        } else if (safeCount < prev.length) {
          return prev.slice(0, safeCount);
        }
        return prev;
      });
    }

    setIsSaved(false);
  };

  // Load initial project if provided, or restore draft from localStorage.
  // Only a genuine project switch reloads: auto-save echoes the current
  // project back through initialProject with a new object identity, and
  // reloading that snapshot overwrote in-progress state with stale data.
  useEffect(() => {
    if (initialProject) {
      if (loadedProjectIdRef.current === initialProject.id) return;
      loadedProjectIdRef.current = initialProject.id;
      setBurnedCode(null);
      setLastBurnedTime(null);
      setBurnFeedback(null);
      setCustomPinOverrides(initialProject.customPinOverrides || {});
      setRuleConfig(buildDefaultRuleConfig(
        initialProject.selectedComponentIds || [],
        initialProject.intent || '',
        initialProject.ledColors || ['Red', 'Green', 'Blue'],
        initialProject.componentCounts || {}
      ));
      setProjectId(initialProject.id);
      setSelectedPopularIds(initialProject.selectedComponentIds || []);
      setIntent(initialProject.intent || '');
      setAiResult(initialProject.result || null);
      setProjectName(initialProject.name || '');
      if (initialProject.componentCounts) {
        setComponentCounts(initialProject.componentCounts);
      }
      if (initialProject.ledColors && initialProject.ledColors.length > 0) {
        setLedColors(initialProject.ledColors);
      }
      if (initialProject.resistorValueCounts && initialProject.resistorValueCounts.length > 0) {
        setResistorValueCounts(initialProject.resistorValueCounts);
      }
      if (initialProject.resistors && initialProject.resistors.length > 0) {
        setResistors(initialProject.resistors);
      } else if (initialProject.resistorValue) {
        setResistors([{ id: 'R1', value: initialProject.resistorValue }]);
      }
      if (initialProject.componentConnectionModes) {
        setComponentConnectionModes(initialProject.componentConnectionModes);
      }
      setIsSaved(true);
      setAutoSaveStatus('saved');
      if (initialProject.timestamp) {
        setLastSavedTime(new Date(initialProject.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
      }
      lastSavedStateRef.current = JSON.stringify({
        selectedComponentIds: initialProject.selectedComponentIds,
        intent: initialProject.intent,
        result: initialProject.result,
        name: initialProject.name,
        resistors: initialProject.resistors || [{ id: 'R1', value: initialProject.resistorValue || '220Ω' }],
        componentConnectionModes: initialProject.componentConnectionModes || {},
        componentCounts: initialProject.componentCounts || {},
        ledColors: initialProject.ledColors || [],
        resistorValueCounts: initialProject.resistorValueCounts || []
      });
    } else {
      // A template/project is already loaded in this mount; a localStorage
      // draft must not overwrite it.
      if (loadedProjectIdRef.current) return;
      // Check if there is an existing draft in localStorage to prevent data loss
      try {
        const draftStr = localStorage.getItem('steam_custom_builder_draft');
        if (draftStr) {
          const draft = JSON.parse(draftStr);
          if (draft && ((draft.selectedComponentIds && draft.selectedComponentIds.length > 0) || (draft.intent && draft.intent.trim().length > 0) || draft.result)) {
            loadedProjectIdRef.current = draft.id || 'draft';
            if (draft.id) setProjectId(draft.id);
            if (draft.selectedComponentIds) setSelectedPopularIds(draft.selectedComponentIds);
            if (draft.intent) setIntent(draft.intent);
            if (draft.result) setAiResult(draft.result);
            if (draft.name) setProjectName(draft.name);
            if (draft.componentCounts) setComponentCounts(draft.componentCounts);
            if (draft.ledColors) setLedColors(draft.ledColors);
            if (draft.resistorValueCounts) setResistorValueCounts(draft.resistorValueCounts);
            if (draft.resistors && draft.resistors.length > 0) {
              setResistors(draft.resistors);
            } else if (draft.resistorValue) {
              setResistors([{ id: 'R1', value: draft.resistorValue }]);
            }
            if (draft.componentConnectionModes) {
              setComponentConnectionModes(draft.componentConnectionModes);
            }
            setDraftRestoredBanner(true);
            if (draft.timestamp) {
              setLastSavedTime(new Date(draft.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
            }
            lastSavedStateRef.current = JSON.stringify({
              selectedComponentIds: draft.selectedComponentIds,
              intent: draft.intent,
              result: draft.result,
              name: draft.name,
              resistors: draft.resistors || [{ id: 'R1', value: draft.resistorValue || '220Ω' }],
              componentConnectionModes: draft.componentConnectionModes || {},
              componentCounts: draft.componentCounts || {},
              ledColors: draft.ledColors || [],
              resistorValueCounts: draft.resistorValueCounts || []
            });
          }
        }
      } catch (e) {
        console.error("Failed to restore draft from localStorage", e);
      }
    }
  }, [initialProject]);

  // Core auto-save execution function
  const executeAutoSave = useCallback((
    currentId: string,
    currentName: string,
    currentIntent: string,
    currentComponentIds: string[],
    currentResult: AIResult | null,
    currentResistors: ResistorItem[],
    currentConnectionModes: Record<string, ConnectionMode>,
    currentCounts?: Record<string, number>,
    currentColors?: string[],
    currentValCounts?: ResistorValueCount[]
  ) => {
    const primaryResistorVal = currentResistors[0]?.value || '220Ω';
    const counts = currentCounts || componentCounts;
    const colors = currentColors || ledColors;
    const valCounts = currentValCounts || resistorValueCounts;

    const currentStateStr = JSON.stringify({
      selectedComponentIds: currentComponentIds,
      intent: currentIntent,
      result: currentResult,
      name: currentName,
      resistors: currentResistors,
      componentConnectionModes: currentConnectionModes,
      componentCounts: counts,
      ledColors: colors,
      resistorValueCounts: valCounts
    });

    // Skip if nothing changed from last saved state
    if (currentStateStr === lastSavedStateRef.current) {
      return;
    }

    const timestamp = Date.now();

    // Always update draft in localStorage
    const draftData = {
      id: currentId,
      name: currentName || currentIntent.slice(0, 30) || 'Custom Project Draft',
      selectedComponentIds: currentComponentIds,
      intent: currentIntent,
      result: currentResult,
      resistorValue: primaryResistorVal,
      resistors: currentResistors,
      componentConnectionModes: currentConnectionModes,
      componentCounts: counts,
      ledColors: colors,
      resistorValueCounts: valCounts,
      timestamp
    };
    try {
      localStorage.setItem('steam_custom_builder_draft', JSON.stringify(draftData));
    } catch (e) {
      console.error("Failed to save draft to localStorage", e);
    }

    // If aiResult exists, update the full project in localStorage
    if (currentResult) {
      const projectToSave: SavedProject = {
        id: currentId,
        name: currentName.trim() || currentIntent.slice(0, 30) || 'Custom Arduino Project',
        timestamp,
        selectedComponentIds: currentComponentIds,
        intent: currentIntent,
        result: currentResult,
        resistorValue: primaryResistorVal,
        resistors: currentResistors,
        componentConnectionModes: currentConnectionModes,
        componentCounts: counts,
        ledColors: colors,
        resistorValueCounts: valCounts
      };

      onSave(projectToSave);
      onProjectChange(projectToSave);
      setIsSaved(true);
    }

    lastSavedStateRef.current = currentStateStr;
    setAutoSaveStatus('saved');
    const now = new Date();
    setLastSavedTime(now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
  }, [onSave, onProjectChange, componentCounts, ledColors, resistorValueCounts]);

  // Trigger auto-save whenever wiring configuration, components, resistors list, connection modes, or counts change
  useEffect(() => {
    if (isInitialMount.current) {
      isInitialMount.current = false;
      return;
    }

    if (!autoSaveEnabled) return;

    const currentStateStr = JSON.stringify({
      selectedComponentIds: selectedPopularIds,
      intent,
      result: aiResult,
      name: projectName,
      resistors,
      componentConnectionModes,
      componentCounts,
      ledColors,
      resistorValueCounts
    });

    if (currentStateStr === lastSavedStateRef.current) {
      return;
    }

    setAutoSaveStatus('saving');

    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }

    // Debounce to batch rapid keystrokes/clicks while ensuring prompt auto-save
    debounceTimerRef.current = setTimeout(() => {
      executeAutoSave(
        projectId, 
        projectName, 
        intent, 
        selectedPopularIds, 
        aiResult, 
        resistors, 
        componentConnectionModes,
        componentCounts,
        ledColors,
        resistorValueCounts
      );
    }, 500);

    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
    };
  }, [
    selectedPopularIds, 
    intent, 
    projectName, 
    aiResult, 
    resistors, 
    componentConnectionModes, 
    componentCounts, 
    ledColors, 
    resistorValueCounts, 
    autoSaveEnabled, 
    projectId, 
    executeAutoSave
  ]);

  // Flush auto-save immediately on page unload/navigation to prevent data loss
  useEffect(() => {
    const handleBeforeUnload = () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
      executeAutoSave(
        projectId, 
        projectName, 
        intent, 
        selectedPopularIds, 
        aiResult, 
        resistors, 
        componentConnectionModes,
        componentCounts,
        ledColors,
        resistorValueCounts
      );
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [
    projectId, 
    projectName, 
    intent, 
    selectedPopularIds, 
    aiResult, 
    resistors, 
    componentConnectionModes, 
    componentCounts, 
    ledColors, 
    resistorValueCounts, 
    executeAutoSave
  ]);

  const togglePopularComponent = (id: string) => {
    setSelectedPopularIds(prev => {
      const isRemoving = prev.includes(id);
      const next = isRemoving ? prev.filter(i => i !== id) : [...prev, id];
      
      if (!isRemoving) {
        if (!componentCounts[id]) {
          setComponentCounts(curr => ({ ...curr, [id]: 1 }));
        }

        // When adding a new component, assign initial default connection mode
        const defaultMode: ConnectionMode = ['led', 'resistor', 'resistor-330', 'ldr', 'push-button'].includes(id) 
          ? 'breadboard' 
          : 'direct';
        
        setComponentConnectionModes(curr => ({
          ...curr,
          [id]: curr[id] || defaultMode
        }));

        setPendingRoutingComponentId(id);
      } else {
        if (pendingRoutingComponentId === id) {
          setPendingRoutingComponentId(null);
        }
      }

      // If user adds ds18b20 and no resistor has 4.7kΩ, ensure a 4.7kΩ resistor is available
      if (!isRemoving && id === 'ds18b20') {
        const has4k7 = resistorValueCounts.some(r => r.value === '4.7kΩ' && r.count > 0);
        if (!has4k7) {
          const updatedValCounts = [...resistorValueCounts];
          const existingIdx = updatedValCounts.findIndex(r => r.value === '4.7kΩ');
          if (existingIdx >= 0) {
            updatedValCounts[existingIdx].count = Math.max(1, updatedValCounts[existingIdx].count);
          } else {
            updatedValCounts.push({ value: '4.7kΩ', count: 1, label: 'DS18B20 1-Wire' });
          }
          setResistorValueCounts(updatedValCounts);
          syncResistorsFromValueCounts(updatedValCounts);
        }
      }

      // If user adds dht11, automatically reveal the diagnostic inspection view and suggest 10kΩ pull-up
      if (!isRemoving && (id === 'dht11' || id === 'dht11-sensor')) {
        setShowDht11Diagnostic(true);
        const has10k = resistorValueCounts.some(r => (r.value === '10kΩ' || r.value === '10k') && r.count > 0);
        if (!has10k) {
          const updatedValCounts = [...resistorValueCounts];
          const existingIdx = updatedValCounts.findIndex(r => r.value === '10kΩ' || r.value === '10k');
          if (existingIdx >= 0) {
            updatedValCounts[existingIdx].count = Math.max(1, updatedValCounts[existingIdx].count);
          } else {
            updatedValCounts.push({ value: '10kΩ', count: 1, label: '10kΩ Pull-Up / LDR' });
          }
          setResistorValueCounts(updatedValCounts);
          syncResistorsFromValueCounts(updatedValCounts);
        }
      }

      const newConfig = buildDefaultRuleConfig(next, intent, ledColors, componentCounts);
      setRuleConfig(newConfig);

      if (next.length > 0) {
        let targetSelected = [...next];
        if (!targetSelected.includes('uno')) {
          targetSelected = ['uno', ...targetSelected];
        }
        const activeResistors = syncResistorsFromValueCounts(resistorValueCounts);
        const refreshed = generateSchematicLocal(
          targetSelected,
          intent,
          activeResistors,
          componentConnectionModes,
          componentCounts,
          ledColors,
          newConfig,
          customPinOverrides
        );
        setAiResult(refreshed);
      } else {
        setAiResult(null);
      }

      return next;
    });
    setIsSaved(false);
  };

  // Direct toggle for component connection mode (Direct vs Breadboard)
  const setComponentMode = (compId: string, mode: ConnectionMode) => {
    const updatedModes = { ...componentConnectionModes, [compId]: mode };
    setComponentConnectionModes(updatedModes);

    if (pendingRoutingComponentId === compId) {
      setPendingRoutingComponentId(null);
    }

    // If schematic is already generated, refresh it immediately without conflicts or duplicate pins
    if (aiResult) {
      const refreshed = generateSchematicLocal(
        selectedPopularIds, 
        intent, 
        resistors, 
        updatedModes,
        componentCounts,
        ledColors
      );
      setAiResult(refreshed);
      executeAutoSave(
        projectId, 
        projectName, 
        intent, 
        selectedPopularIds, 
        refreshed, 
        resistors, 
        updatedModes,
        componentCounts,
        ledColors,
        resistorValueCounts
      );
    }
    setIsSaved(false);
  };

  const isResistorSelected = selectedPopularIds.includes('resistor') || selectedPopularIds.includes('resistor-330');
  const isDS18B20Selected = selectedPopularIds.includes('ds18b20');
  const isLEDSelected = selectedPopularIds.includes('led');
  const isDHT11Selected = selectedPopularIds.includes('dht11') || selectedPopularIds.includes('dht11-sensor');

  // Diagnostic View State for DHT11 & Common Wiring Errors
  const [showDht11Diagnostic, setShowDht11Diagnostic] = useState(false);
  const [isDhtInCanvas, setIsDhtInCanvas] = useState(() => {
    try {
      const savedComps = localStorage.getItem('steam_circuit_components');
      if (savedComps) {
        const parsed = JSON.parse(savedComps);
        return parsed.some((c: any) => c.defId === 'dht11-sensor' || c.defId === 'dht11');
      }
    } catch {}
    return false;
  });

  // Re-check canvas on window focus or storage changes
  useEffect(() => {
    const checkCanvas = () => {
      try {
        const savedComps = localStorage.getItem('steam_circuit_components');
        if (savedComps) {
          const parsed = JSON.parse(savedComps);
          setIsDhtInCanvas(parsed.some((c: any) => c.defId === 'dht11-sensor' || c.defId === 'dht11'));
        }
      } catch {}
    };
    checkCanvas();
    window.addEventListener('focus', checkCanvas);
    window.addEventListener('storage', checkCanvas);
    return () => {
      window.removeEventListener('focus', checkCanvas);
      window.removeEventListener('storage', checkCanvas);
    };
  }, []);

  // Determine target DHT pin from user sketch / burned code
  const targetCodeDhtPin = useMemo(() => {
    const code = burnedCode || aiResult?.code || '';
    const match = code.match(/#define\s+DHTPIN\s+([a-zA-Z0-9_]+)/i) ||
                  code.match(/DHT\s+[a-zA-Z0-9_]+\s*\(\s*([a-zA-Z0-9_]+)/i);
    if (match) {
      return match[1].replace(/^d/i, 'D').toUpperCase();
    }
    return 'D8';
  }, [burnedCode, aiResult]);

  // Current DHT pins from custom overrides or undefined (falls back to live canvas inspection)
  const currentDhtPins = useMemo<Partial<DHT11PinConnectionState> | undefined>(() => {
    if (customPinOverrides.dht11) {
      return {
        pin1_vcc: customPinOverrides.dht11.VCC || '5V',
        pin2_data: customPinOverrides.dht11.DATA || targetCodeDhtPin,
        pin3_nc: customPinOverrides.dht11.NC || 'Disconnected',
        pin4_gnd: customPinOverrides.dht11.GND || 'GND',
        hasPullUpResistor: selectedPopularIds.includes('resistor') || selectedPopularIds.includes('resistor-330'),
        codeTargetPin: targetCodeDhtPin
      };
    }
    return undefined;
  }, [customPinOverrides, selectedPopularIds, targetCodeDhtPin]);

  // Apply known-working reference configuration to project state
  const handleApplyDhtReferenceFix = (refState: DHT11PinConnectionState) => {
    if (!selectedPopularIds.includes('dht11')) {
      setSelectedPopularIds(prev => [...prev, 'dht11']);
    }
    if (!selectedPopularIds.includes('resistor')) {
      setSelectedPopularIds(prev => [...prev, 'resistor']);
    }
    setCustomPinOverrides(prev => ({
      ...prev,
      dht11: {
        VCC: refState.pin1_vcc || '5V',
        DATA: refState.pin2_data || 'D8',
        NC: refState.pin3_nc || 'Disconnected',
        GND: refState.pin4_gnd || 'GND'
      }
    }));
    setIsSaved(false);
  };

  // Timer ref for debounced automatic regeneration of Arduino sketch upon Action Mapping edits
  const autoRegenTimerRef = useRef<NodeJS.Timeout | null>(null);

  const handleUpdateRuleConfigAndRegen = (newCfg: UnifiedRuleConfig) => {
    setRuleConfig(newCfg);
    setIsSaved(false);

    if (autoRegenTimerRef.current) clearTimeout(autoRegenTimerRef.current);
    autoRegenTimerRef.current = setTimeout(() => {
      handleCompileRules(newCfg);
    }, 250);
  };

  const handleManualSave = () => {
    executeAutoSave(projectId, projectName, intent, selectedPopularIds, aiResult, resistors, componentConnectionModes);
  };

  return (
    <div className="space-y-6">
      {/* Draft Restored Banner */}
      {draftRestoredBanner && (
        <div className="bg-lab-accent/10 border border-lab-accent/30 rounded-xl px-4 py-2.5 flex items-center justify-between text-xs text-lab-accent">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-lab-accent shrink-0" />
            <span>Restored your active wiring project from localStorage automatically.</span>
          </div>
          <button 
            onClick={() => setDraftRestoredBanner(false)}
            className="text-xs hover:text-white transition-colors underline font-medium"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Header and Auto-Save Status Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold flex items-center gap-2">
            <Zap className="text-lab-accent w-5 h-5" />
            Custom STEAM Builder
          </h2>
          <p className="text-sm text-lab-muted">Design, Wire, Code, and Simulate your Arduino project</p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Assist Mode Toggle (AI Assistant vs Self-Processing) */}
          <div className="flex items-center bg-black/60 p-1 rounded-xl border border-lab-border shadow-sm">
            <button aria-label="Use Gemini AI for intelligent natural language circuit synthesis and custom code"
              type="button"
              onClick={() => setAssistMode('ai')}
              className={cn(
                "flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all",
                assistMode === 'ai'
                  ? "bg-purple-600/30 text-purple-200 border border-purple-500/50 shadow-sm shadow-purple-500/20"
                  : "text-lab-muted hover:text-white"
              )}
              title="Use Gemini AI for intelligent natural language circuit synthesis and custom code"
            >
              <Sparkles className="w-3.5 h-3.5 text-purple-400" />
              <span>AI Assistant</span>
              <span className="text-[9px] bg-purple-500/30 text-purple-300 px-1 py-0.2 rounded font-mono">Gemini</span>
            </button>
            <button aria-label="Use deterministic offline rule engine with instant local execution"
              type="button"
              onClick={() => setAssistMode('self-processing')}
              className={cn(
                "flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all",
                assistMode === 'self-processing'
                  ? "bg-amber-500/20 text-amber-300 border border-amber-500/40 shadow-sm shadow-amber-500/10"
                  : "text-lab-muted hover:text-white"
              )}
              title="Use deterministic offline rule engine with instant local execution"
            >
              <Zap className="w-3.5 h-3.5 text-amber-400" />
              <span>Self-Processing</span>
              <span className="text-[9px] bg-amber-500/20 text-amber-300 px-1 py-0.2 rounded font-mono">Local</span>
            </button>
          </div>

          {/* Starter Templates Library Button */}
          <button aria-label="Browse pre-built starter templates library (Blink LED, Distance Sensor Alarm, etc.)"
            type="button"
            onClick={() => setIsTemplatesModalOpen(true)}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold transition-all bg-lab-card hover:bg-white/10 text-white border border-lab-border hover:border-lab-accent/50 shadow-sm"
            title="Browse pre-built starter templates library (Blink LED, Distance Sensor Alarm, etc.)"
          >
            <Sparkles className="w-3.5 h-3.5 text-lab-accent" />
            <span>Starter Templates</span>
            <span className="text-[10px] bg-lab-accent/20 text-lab-accent px-1.5 py-0.5 rounded font-bold">
              {STARTER_TEMPLATES.length}
            </span>
          </button>

          {/* Auto-Save Status Indicator */}
          <div 
            className={cn(
              "flex items-center gap-2 px-3 py-2 rounded-xl border text-xs transition-all",
              autoSaveStatus === 'saving' 
                ? "bg-lab-accent/10 border-lab-accent/50 text-lab-accent shadow-sm" 
                : "bg-black/30 border-lab-border text-lab-muted"
            )}
            title={autoSaveEnabled ? "Auto-save is actively writing to localStorage" : "Auto-save is paused"}
          >
            {autoSaveStatus === 'saving' ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin text-lab-accent shrink-0" />
                <span className="text-[11px] font-semibold text-lab-accent whitespace-nowrap">Auto-saving...</span>
              </>
            ) : (
              <>
                <Cloud className="w-3.5 h-3.5 text-green-400 shrink-0" />
                <span className="text-[11px] font-medium text-lab-text whitespace-nowrap">
                  {lastSavedTime ? `Auto-saved ${lastSavedTime}` : 'Auto-save active'}
                </span>
              </>
            )}

            <button aria-label="Toggle Auto-save protection"
              type="button"
              onClick={() => setAutoSaveEnabled(prev => !prev)}
              className={cn(
                "text-[9px] px-1.5 py-0.5 rounded font-bold uppercase transition-colors ml-1",
                autoSaveEnabled 
                  ? "bg-green-500/20 text-green-400 hover:bg-green-500/30" 
                  : "bg-yellow-500/20 text-yellow-400 hover:bg-yellow-500/30"
              )}
              title="Toggle Auto-save protection"
            >
              {autoSaveEnabled ? 'ON' : 'OFF'}
            </button>
          </div>

          {/* Universal Hardware Simulator Toggle Button */}
          <button aria-label="Interactive Universal Hardware Simulator for all circuit components"
            type="button"
            onClick={() => {
              if (aiResult) {
                const el = document.getElementById('temperature-led-simulator');
                if (el) {
                  el.scrollIntoView({ behavior: 'smooth' });
                  return;
                }
              }
              setShowManualSimulator(prev => !prev);
            }}
            className={cn(
              "flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold transition-all border shadow-sm",
              (showManualSimulator || aiResult)
                ? "bg-amber-500/15 text-amber-300 border-amber-500/40 hover:bg-amber-500/25"
                : "bg-black/30 hover:bg-white/5 text-lab-text border-lab-border"
            )}
            title="Interactive Universal Hardware Simulator for all circuit components"
          >
            <Cpu className="w-3.5 h-3.5 text-amber-400" />
            <span>{showManualSimulator && !aiResult ? 'Hide Simulator' : 'Hardware Simulator'}</span>
          </button>

          {/* DHT11 Wiring Diagnostic Toggle Button */}
          <button aria-label="Compare DHT11 pinout against verified reference configuration to detect swapped VCC/DATA pins, reverse polarity, or missing pull-up"
            type="button"
            onClick={() => setShowDht11Diagnostic(prev => !prev)}
            className={cn(
              "flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold transition-all border shadow-sm",
              showDht11Diagnostic
                ? "bg-sky-500/20 text-sky-300 border-sky-500/50 shadow-sky-500/10"
                : (isDHT11Selected || isDhtInCanvas)
                  ? "bg-amber-500/20 text-amber-300 border-amber-500/50 hover:bg-amber-500/30 ring-1 ring-amber-500/40"
                  : "bg-lab-card hover:bg-white/10 text-white border-lab-border"
            )}
            title="Compare DHT11 pinout against verified reference configuration to detect swapped VCC/DATA pins, reverse polarity, or missing pull-up"
          >
            <Thermometer className="w-3.5 h-3.5 text-sky-400" />
            <span>{showDht11Diagnostic ? 'Hide DHT11 Diagnostic' : 'DHT11 Diagnostic'}</span>
            {(isDHT11Selected || isDhtInCanvas) && (
              <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse" />
            )}
          </button>

          {/* Project Name and Manual Save */}
          {aiResult && (
            <div className="flex items-center gap-2">
              <input aria-label="Project Name..."
                type="text"
                value={projectName}
                onChange={(e) => {
                  setProjectName(e.target.value);
                  setIsSaved(false);
                }}
                placeholder="Project Name..."
                className="bg-black/30 border border-lab-border rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-lab-accent w-36 sm:w-52 transition-all"
              />
              <button aria-label="Force instant save to localStorage"
                onClick={handleManualSave}
                disabled={!projectName.trim() && !intent.trim()}
                className={cn(
                  "flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-all shrink-0",
                  isSaved 
                    ? "bg-green-500/20 text-green-400 border border-green-500/50" 
                    : "bg-lab-accent text-white hover:bg-orange-600 shadow-lg shadow-lab-accent/20"
                )}
                title="Force instant save to localStorage"
              >
                {isSaved ? <CheckCircle2 className="w-3.5 h-3.5" /> : <Save className="w-3.5 h-3.5" />}
                {isSaved ? 'Saved' : 'Save'}
              </button>
            </div>
          )}

          {/* Share & QR Code Button for Student & Instructor Sharing */}
          <button aria-label="Generate shareable URL and QR code for student project submission"
            type="button"
            onClick={() => setIsShareModalOpen(true)}
            disabled={selectedPopularIds.length === 0 && !intent.trim()}
            className={cn(
              "flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-all border shadow-sm",
              selectedPopularIds.length === 0 && !intent.trim()
                ? "opacity-50 cursor-not-allowed bg-black/20 text-slate-500 border-lab-border"
                : "bg-purple-600/20 hover:bg-purple-600/30 text-purple-300 border-purple-500/40 hover:border-purple-400 shadow-purple-900/10 cursor-pointer"
            )}
            title="Generate shareable URL and QR code for student project submission"
          >
            <QrCode className="w-3.5 h-3.5 text-purple-300" />
            <span>Share & QR</span>
          </button>
        </div>
      </div>

      {/* Template Notification Toast */}
      {templateNotification && (
        <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-xl px-4 py-3 flex items-center justify-between text-xs text-emerald-400 shadow-sm animate-fadeIn">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{templateNotification}</span>
          </div>
          <button 
            onClick={() => setTemplateNotification(null)}
            className="text-xs hover:text-white underline font-semibold"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Quick Starter Templates Bar */}
      <div className="bg-black/30 border border-lab-border/70 rounded-2xl p-3 flex flex-col md:flex-row items-start md:items-center justify-between gap-3">
        <div className="flex items-center gap-2 shrink-0">
          <Sparkles className="w-4 h-4 text-lab-accent shrink-0" />
          <span className="text-xs font-bold uppercase tracking-wider text-slate-300">Quick Starter Templates:</span>
        </div>
        <div className="flex flex-wrap items-center gap-2 flex-1">
          {STARTER_TEMPLATES.slice(0, 5).map(tpl => (
            <button aria-label={`Load "${tpl.name}" (${tpl.difficulty} • ${tpl.estimatedTime})`}
              key={tpl.id}
              type="button"
              onClick={() => handleLoadStarterTemplate(tpl)}
              className="text-xs bg-lab-card hover:bg-white/10 border border-lab-border/80 hover:border-lab-accent/50 text-slate-300 hover:text-white px-2.5 py-1.5 rounded-xl font-medium transition-all flex items-center gap-1.5 shadow-sm"
              title={`Load "${tpl.name}" (${tpl.difficulty} • ${tpl.estimatedTime})`}
            >
              <span>{tpl.id === 'blink-led' ? '⚡' : tpl.id === 'distance-sensor-alarm' ? '🚨' : tpl.id === 'smart-night-light' ? '💡' : tpl.id === 'water-temperature-alarm' ? '🌡️' : '🕹️'}</span>
              <span>{tpl.name}</span>
              <span className="text-[9px] opacity-60">({tpl.estimatedTime})</span>
            </button>
          ))}
          <button
            type="button"
            onClick={() => setIsTemplatesModalOpen(true)}
            className="text-xs text-lab-accent hover:text-orange-400 font-bold px-2 py-1 transition-colors underline flex items-center gap-1"
          >
            <span>+ View All ({STARTER_TEMPLATES.length})</span>
          </button>
        </div>
      </div>

      <div className="space-y-8">
        {/* Component Selector */}
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold uppercase tracking-widest text-lab-muted">Select Components</h3>
            <div className="flex items-center gap-3">
              <span className="text-[11px] text-lab-muted">
                {selectedPopularIds.length} component{selectedPopularIds.length === 1 ? '' : 's'} selected • auto-saved
              </span>
              <button
                type="button"
                onClick={() => handleCompileRules()}
                disabled={selectedPopularIds.length === 0}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/40 transition-all shadow-sm disabled:opacity-40"
              >
                <Zap className="w-3.5 h-3.5" />
                <span>Compile Circuit</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
            {POPULAR_COMPONENTS.map(comp => {
              const Icon = ICON_MAP[comp.icon] || Zap;
              const isSelected = selectedPopularIds.includes(comp.id) || (comp.id === 'resistor' && selectedPopularIds.includes('resistor-330'));
              const isLed = comp.id === 'led';
              const isResistor = comp.id === 'resistor' || comp.id === 'resistor-330';
              
              // Total quantity of this component
              const count = isResistor 
                ? resistorValueCounts.reduce((sum, r) => sum + r.count, 0)
                : (componentCounts[comp.id] || 1);

              return (
                <div
                  key={comp.id}
                  onClick={() => {
                    if (!isSelected) {
                      togglePopularComponent(comp.id);
                    }
                  }}
                  className={cn(
                    "flex flex-col justify-between p-3 rounded-2xl border transition-all relative group select-none cursor-pointer",
                    isSelected 
                      ? "bg-lab-accent/10 border-lab-accent text-white shadow-lg shadow-lab-accent/10 scale-[1.01]" 
                      : "bg-lab-card border-lab-border text-lab-muted hover:border-lab-muted hover:text-lab-text"
                  )}
                >
                  {/* Top Bar: Icon + Remove button or Tag */}
                  <div className="flex items-start justify-between w-full mb-2">
                    <div className={cn(
                      "w-8 h-8 rounded-xl flex items-center justify-center border transition-all",
                      isSelected 
                        ? "bg-lab-accent/20 border-lab-accent/40 text-lab-accent" 
                        : "bg-black/30 border-lab-border text-lab-muted"
                    )}>
                      <Icon className="w-4 h-4" />
                    </div>

                    {isSelected ? (
                      <button aria-label={`Remove ${comp.name}`}
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          togglePopularComponent(comp.id);
                        }}
                        className="p-1 rounded-lg text-lab-muted hover:text-red-400 hover:bg-red-500/10 transition-colors"
                        title={`Remove ${comp.name}`}
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    ) : comp.id === 'ds18b20' ? (
                      <span className="text-[8px] bg-blue-500/20 text-blue-400 px-1.5 py-0.5 rounded font-bold uppercase">
                        1-Wire
                      </span>
                    ) : null}
                  </div>

                  {/* Component Info */}
                  <div className="mb-2">
                    <span className="text-xs font-bold text-white block leading-tight">
                      {comp.name}
                    </span>

                    {/* LED Multi-Color Indicator Dots */}
                    {isSelected && isLed && (
                      <div className="flex items-center gap-1 mt-1.5 flex-wrap">
                        {ledColors.slice(0, count).map((colName, cIdx) => {
                          const colMeta = STANDARD_LED_COLORS.find(c => c.name.toLowerCase() === colName.toLowerCase()) || STANDARD_LED_COLORS[0];
                          return (
                            <span 
                              key={cIdx} 
                              className="w-2.5 h-2.5 rounded-full inline-block border border-white/30"
                              style={{ backgroundColor: colMeta.hex, boxShadow: `0 0 6px ${colMeta.glow}` }}
                              title={`LED #${cIdx + 1}: ${colName}`}
                            />
                          );
                        })}
                        <span className="text-[10px] text-lab-muted font-mono ml-1 font-semibold">
                          {count}x ({ledColors.slice(0, count).join(', ')})
                        </span>
                      </div>
                    )}

                    {/* Resistor Custom Values & Numbers */}
                    {isSelected && isResistor && (
                      <div className="text-[10px] text-lab-accent font-mono mt-1 font-semibold truncate" title={resistorValueCounts.filter(r => r.count > 0).map(r => `${r.count}x ${r.value}`).join(', ')}>
                        {resistorValueCounts.filter(r => r.count > 0).map(r => `${r.count}x ${r.value}`).join(', ') || `${count}x Custom`}
                      </div>
                    )}

                    {/* Other components count tag */}
                    {isSelected && !isLed && !isResistor && count > 1 && (
                      <div className="text-[10px] text-lab-accent font-mono mt-1 font-semibold">
                        {count} Units active
                      </div>
                    )}
                  </div>

                  {/* Bottom Controls: Quantity Stepper & Adjust Screen Trigger */}
                  {isSelected ? (
                    <div 
                      className="mt-auto pt-2 border-t border-lab-border/60 flex items-center justify-between gap-1"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {/* Mini Stepper */}
                      <div className="flex items-center bg-black/60 border border-lab-border rounded-lg p-0.5">
                        <button aria-label="Decrease count"
                          type="button"
                          onClick={() => {
                            if (isResistor) {
                              setConfiguringComponentId(comp.id);
                            } else {
                              handleUpdateComponentCount(comp.id, Math.max(1, count - 1));
                            }
                          }}
                          disabled={count <= 1}
                          className="w-5 h-5 flex items-center justify-center text-lab-muted hover:text-white rounded disabled:opacity-20 text-xs font-bold"
                          title="Decrease count"
                        >
                          -
                        </button>
                        <span className="w-5 text-center text-xs font-mono font-bold text-lab-accent">
                          {count}
                        </span>
                        <button aria-label="Increase count"
                          type="button"
                          onClick={() => {
                            if (isResistor) {
                              setConfiguringComponentId(comp.id);
                            } else {
                              handleUpdateComponentCount(comp.id, Math.min(8, count + 1));
                            }
                          }}
                          disabled={count >= 8}
                          className="w-5 h-5 flex items-center justify-center text-lab-muted hover:text-white rounded disabled:opacity-20 text-xs font-bold"
                          title="Increase count"
                        >
                          +
                        </button>
                      </div>

                      {/* Small Screen / Adjust Button */}
                      <button aria-label="Adjust count, colors & values"
                        type="button"
                        onClick={() => setConfiguringComponentId(comp.id)}
                        className="px-2 py-1 bg-lab-accent/15 hover:bg-lab-accent/25 text-lab-accent border border-lab-accent/30 rounded-lg text-[10px] font-bold flex items-center gap-1 transition-all"
                        title="Adjust count, colors & values"
                      >
                        <Sliders className="w-3 h-3" />
                        <span>Adjust</span>
                      </button>
                    </div>
                  ) : (
                    <div className="mt-auto pt-2 text-[10px] text-lab-muted flex items-center justify-between">
                      <span>Add to circuit</span>
                      <Plus className="w-3.5 h-3.5 opacity-60 group-hover:opacity-100 group-hover:text-lab-accent transition-all" />
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Component Configuration Small Screen / Modal */}
          <ComponentConfigModal
            isOpen={configuringComponentId !== null}
            onClose={() => setConfiguringComponentId(null)}
            componentId={configuringComponentId}
            componentCounts={componentCounts}
            onUpdateCount={handleUpdateComponentCount}
            ledColors={ledColors}
            onUpdateLedColors={(colors) => {
              setLedColors(colors);
              setIsSaved(false);
            }}
            resistorValueCounts={resistorValueCounts}
            onUpdateResistorValueCounts={(valCounts) => {
              setResistorValueCounts(valCounts);
              syncResistorsFromValueCounts(valCounts);
              setIsSaved(false);
            }}
          />

          {/* Helper banner when DS18B20 is selected without any resistor */}
          {isDS18B20Selected && !isResistorSelected && (
            <div className="bg-blue-500/10 border border-blue-500/30 rounded-xl px-4 py-2.5 flex items-center justify-between text-xs text-blue-300">
              <div className="flex items-center gap-2">
                <Thermometer className="w-4 h-4 text-blue-400 shrink-0" />
                <span>
                  <strong>DS18B20 Selected:</strong> Waterproof 1-Wire sensors require a <strong>4.7kΩ pull-up resistor</strong> between VCC and DATA.
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSelectedPopularIds(prev => [...prev, 'resistor']);
                  const updatedValCounts = [{ value: '4.7kΩ', count: 1, label: 'DS18B20 1-Wire' }];
                  setResistorValueCounts(updatedValCounts);
                  syncResistorsFromValueCounts(updatedValCounts);
                  setIsSaved(false);
                }}
                className="px-2.5 py-1 bg-blue-500/20 hover:bg-blue-500/30 text-blue-200 border border-blue-500/40 rounded-lg text-[11px] font-bold transition-colors whitespace-nowrap ml-2"
              >
                + Add 4.7kΩ Resistor
              </button>
            </div>
          )}

          {/* Helper banner when DHT11 is selected or detected in canvas */}
          {(isDHT11Selected || isDhtInCanvas) && (
            <div className="bg-sky-500/10 border border-sky-500/30 rounded-xl px-4 py-3 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs text-sky-300 shadow-sm">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-sky-500/20 border border-sky-500/40 flex items-center justify-center text-sky-400 shrink-0">
                  <Thermometer className="w-4 h-4" />
                </div>
                <div>
                  <div className="font-bold text-white flex items-center gap-2">
                    <span>DHT11 Temperature & Humidity Sensor Active</span>
                    <span className="text-[10px] bg-sky-500/20 text-sky-300 px-2 py-0.5 rounded-full font-mono border border-sky-500/40">
                      Guided Diagnostics Available
                    </span>
                  </div>
                  <p className="text-[11px] text-sky-300/80 mt-0.5">
                    Compare your circuit wiring against the known-working reference configuration to detect swapped VCC/DATA pins, reversed polarity, floating signal bus, or pinout discrepancies.
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setShowDht11Diagnostic(prev => !prev)}
                  className={cn(
                    "px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 shadow-sm",
                    showDht11Diagnostic
                      ? "bg-slate-700 hover:bg-slate-600 text-white border border-slate-600"
                      : "bg-sky-500 hover:bg-sky-400 text-slate-950 font-extrabold shadow-sky-500/20"
                  )}
                >
                  <GitCompare className="w-3.5 h-3.5" />
                  <span>{showDht11Diagnostic ? 'Hide Diagnostic View' : 'Inspect Wiring'}</span>
                </button>
              </div>
            </div>
          )}

          {/* Diagnostic View comparing against known-working reference configuration */}
          <AnimatePresence>
            {showDht11Diagnostic && (
              <motion.div
                initial={{ opacity: 0, y: -10, height: 0 }}
                animate={{ opacity: 1, y: 0, height: 'auto' }}
                exit={{ opacity: 0, y: -10, height: 0 }}
                transition={{ duration: 0.25 }}
                className="overflow-hidden space-y-2"
              >
                <div className="flex items-center justify-between px-1">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-sky-400 flex items-center gap-1.5">
                      <Thermometer className="w-4 h-4" /> DHT11 Reference Wiring Verification
                    </span>
                    <span className="text-[10px] bg-slate-800 text-slate-300 px-2 py-0.5 rounded font-mono border border-slate-700">
                      Target Code Pin: {targetCodeDhtPin}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowDht11Diagnostic(false)}
                    className="text-xs text-slate-400 hover:text-white flex items-center gap-1 font-medium px-2 py-1 rounded-lg hover:bg-white/5 transition-colors"
                  >
                    <X className="w-3.5 h-3.5" />
                    <span>Close Diagnostic</span>
                  </button>
                </div>

                <DHT11WiringDiagnosticView
                  currentPins={currentDhtPins}
                  targetCodeDhtPin={targetCodeDhtPin}
                  onApplyReferenceFix={handleApplyDhtReferenceFix}
                />
              </motion.div>
            )}
          </AnimatePresence>

          {/* Physical Connection Architecture & Conflict Prevention (Direct vs. Breadboard) */}
          {selectedPopularIds.length > 0 && (
            <motion.div
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              className="bg-lab-card/90 border border-lab-accent/40 rounded-2xl p-5 space-y-4 shadow-sm"
            >
              {/* Header */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-lab-border/40 pb-3">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-lab-accent/15 border border-lab-accent/30 flex items-center justify-center text-lab-accent shrink-0">
                    <Cable className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h4 className="text-xs font-bold uppercase tracking-wider text-white">Physical Connection Architecture</h4>
                      <span className="text-[10px] bg-emerald-500/20 text-emerald-400 px-2 py-0.5 rounded-md font-bold border border-emerald-500/30 flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3" />
                        Conflict-Free (No Dual Wiring)
                      </span>
                    </div>
                    <p className="text-[11px] text-lab-muted">
                      Specify whether each component connects <strong>directly to Arduino headers</strong> or <strong>mounts via breadboard</strong>. Connections are strictly single-routed to prevent circuit diagram and code conflicts.
                    </p>
                    <button aria-label="Open full interactive Arduino Uno pinout and pin assignment configuration"
                      type="button"
                      onClick={() => setIsPinSidebarOpen(true)}
                      className="mt-2 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/30 text-cyan-300 text-xs font-bold transition-all shadow-sm"
                      title="Open full interactive Arduino Uno pinout and pin assignment configuration"
                    >
                      <Cpu className="w-3.5 h-3.5 text-cyan-400" />
                      <span>Configure Microcontroller Pins & Pinout</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Prompt query banner when a newly added component needs routing preference */}
              {pendingRoutingComponentId && (
                <div className="bg-amber-500/15 border border-amber-500/40 rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 animate-pulse">
                  <div className="flex items-center gap-2.5">
                    <Plug className="w-4 h-4 text-amber-400 shrink-0" />
                    <div className="text-xs text-amber-200">
                      <span className="font-bold">Wiring Query:</span> Is <strong className="text-white underline">{POPULAR_COMPONENTS.find(c => c.id === pendingRoutingComponentId)?.name || pendingRoutingComponentId}</strong> connected directly to Arduino or through breadboard?
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setComponentMode(pendingRoutingComponentId, 'direct')}
                      className="px-3 py-1.5 bg-amber-500 text-black font-bold text-xs rounded-lg hover:bg-amber-400 transition-colors shadow-sm flex items-center gap-1.5"
                    >
                      <Plug className="w-3.5 h-3.5" />
                      Direct to Arduino
                    </button>
                    <button
                      type="button"
                      onClick={() => setComponentMode(pendingRoutingComponentId, 'breadboard')}
                      className="px-3 py-1.5 bg-blue-500 text-white font-bold text-xs rounded-lg hover:bg-blue-400 transition-colors shadow-sm flex items-center gap-1.5"
                    >
                      <Grid className="w-3.5 h-3.5" />
                      Via Breadboard
                    </button>
                  </div>
                </div>
              )}

              {/* Component Connection Cards */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                {selectedPopularIds.map(compId => {
                  const comp = POPULAR_COMPONENTS.find(c => c.id === compId);
                  const compName = comp?.name || compId;
                  const Icon = comp?.icon ? ICON_MAP[comp.icon] || Cpu : Cpu;
                  const currentMode: ConnectionMode = componentConnectionModes[compId] || (
                    ['led', 'resistor', 'resistor-330', 'ldr', 'push-button'].includes(compId)
                      ? 'breadboard'
                      : 'direct'
                  );
                  const isDirect = currentMode === 'direct';

                  return (
                    <div
                      key={compId}
                      className={cn(
                        "rounded-xl border p-3.5 space-y-2.5 transition-all",
                        pendingRoutingComponentId === compId
                          ? "bg-amber-500/10 border-amber-500/50 ring-1 ring-amber-500/30"
                          : isDirect
                            ? "bg-black/40 border-amber-500/30"
                            : "bg-black/40 border-blue-500/30"
                      )}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className={cn(
                            "w-8 h-8 rounded-lg flex items-center justify-center shrink-0 border",
                            isDirect 
                              ? "bg-amber-500/15 border-amber-500/30 text-amber-400" 
                              : "bg-blue-500/15 border-blue-500/30 text-blue-400"
                          )}>
                            <Icon className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-white truncate">{compName}</div>
                            <div className="text-[10px] text-lab-muted">
                              {isDirect ? "Direct jumper cables to Arduino headers" : "Mounted in breadboard tie-points first"}
                            </div>
                          </div>
                        </div>

                        {/* Segmented Mode Selector */}
                        <div className="flex bg-black/70 border border-lab-border rounded-lg p-0.5 shrink-0">
                          <button aria-label="Connect directly from component to Arduino headers (bypassing breadboard)"
                            type="button"
                            onClick={() => setComponentMode(compId, 'direct')}
                            className={cn(
                              "px-2.5 py-1 rounded text-[10px] font-bold transition-all flex items-center gap-1",
                              isDirect
                                ? "bg-amber-500 text-black shadow-sm"
                                : "text-lab-muted hover:text-white"
                            )}
                            title="Connect directly from component to Arduino headers (bypassing breadboard)"
                          >
                            <Plug className="w-3 h-3" />
                            Direct
                          </button>
                          <button aria-label="Mount into breadboard first, then run jumpers to Arduino"
                            type="button"
                            onClick={() => setComponentMode(compId, 'breadboard')}
                            className={cn(
                              "px-2.5 py-1 rounded text-[10px] font-bold transition-all flex items-center gap-1",
                              !isDirect
                                ? "bg-blue-500 text-white shadow-sm"
                                : "text-lab-muted hover:text-white"
                            )}
                            title="Mount into breadboard first, then run jumpers to Arduino"
                          >
                            <Grid className="w-3 h-3" />
                            Breadboard
                          </button>
                        </div>
                      </div>

                      <div className="flex items-center justify-between text-[10px] text-lab-muted pt-1 border-t border-white/5">
                        <span>Physical Route:</span>
                        <span className={isDirect ? "text-amber-300 font-medium" : "text-blue-300 font-medium"}>
                          {isDirect 
                            ? "⚡ Direct Headers (No Breadboard Contact)" 
                            : "🛹 Breadboard Rows ➔ Arduino Jumpers"}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </motion.div>
          )}
        </div>

        {/* Code Logic Element & Stopwatch */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-9 space-y-4">
            {/* Active Burn Feedback Banner */}
            {burnFeedback && (
              <motion.div
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                className="bg-gradient-to-r from-orange-500/20 via-amber-500/20 to-emerald-500/20 border border-orange-500/40 rounded-2xl p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs text-orange-200 shadow-lg"
              >
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-orange-500/20 border border-orange-500/40 flex items-center justify-center text-orange-400 shrink-0">
                    <Flame className="w-4 h-4 fill-current animate-pulse" />
                  </div>
                  <div>
                    <div className="font-bold text-white text-sm">Firmware Burn Complete!</div>
                    <div className="text-orange-300 font-mono text-[11px]">{burnFeedback}</div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const simEl = document.getElementById('temperature-led-simulator');
                    if (simEl) simEl.scrollIntoView({ behavior: 'smooth' });
                  }}
                  className="px-3 py-1.5 bg-orange-500 hover:bg-orange-600 text-black font-bold rounded-xl transition-all flex items-center gap-1.5 text-xs shadow-md shrink-0"
                >
                  <span>View Simulator</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </motion.div>
            )}

            {selectedPopularIds.length > 0 ? (
              <BlockBasedCodingSection
                key={projectId}
                selectedComponentIds={selectedPopularIds}
                ledColors={ledColors}
                initialCode={burnedCode || aiResult?.code}
                onCodeChange={(newCode) => {
                  if (aiResult && aiResult.code !== newCode) {
                    setAiResult(prev => prev ? { ...prev, code: newCode } : prev);
                  }
                }}
                onBurnCode={handleBurnCodeToSimulator}
                lastBurnedTime={lastBurnedTime}
              />
            ) : (
              <div className="bg-gradient-to-b from-[#141820] to-[#0c0e12] border border-lab-border rounded-2xl p-8 text-center space-y-3">
                <div className="w-12 h-12 rounded-xl bg-orange-500/10 border border-orange-500/20 text-orange-400 mx-auto flex items-center justify-center">
                  <Code className="w-6 h-6" />
                </div>
                <h3 className="text-base font-bold text-white uppercase tracking-wider">Block-Based & Text Coding Studio</h3>
                <p className="text-xs text-lab-muted max-w-md mx-auto leading-relaxed">
                  Select your components (such as HC-SR04 Ultrasonic distance sensor, SG90 Servo motor, LEDs, Buzzer) from the catalog above to configure visual blocks, write Arduino C++ code, and burn your logic directly into the hardware simulation.
                </p>
              </div>
            )}
          </div>

          <div className="lg:col-span-3">
            <Stopwatch />
          </div>
        </div>

        {/* Standalone Hardware Simulator preview before generating schematic */}
        {showManualSimulator && !aiResult && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            className="pt-2"
          >
            <TemperatureLedSimulator
              key={projectId}
              projectKey={projectId}
              intent={intent}
              aiResult={aiResult}
              selectedComponentIds={selectedPopularIds}
              ledColors={ledColors}
              componentCounts={componentCounts}
              ruleConfig={ruleConfig}
              customPinOverrides={customPinOverrides}
              onUpdatePinOverrides={(newOverrides) => {
                setCustomPinOverrides(prev => ({ ...prev, ...newOverrides }));
              }}
              burnedCode={burnedCode || undefined}
              lastBurnedTime={lastBurnedTime}
              onReburnCode={() => {
                const c = burnedCode || aiResult?.code;
                if (c) handleBurnCodeToSimulator(c);
              }}
            />
          </motion.div>
        )}

        {/* Interactive Wiring & Schematic Engine */}
        <AnimatePresence>
          {(aiResult || isGenerating) && (
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              className="space-y-6"
            >
              {/* Loading State during synthesis */}
              {isGenerating && (
                <div className="bg-lab-card border border-lab-border rounded-2xl p-12 flex flex-col items-center justify-center gap-4 text-center">
                  <Loader2 className="w-10 h-10 text-lab-accent animate-spin" />
                  <div>
                    <h3 className="text-sm font-bold text-white uppercase tracking-wider">Synthesizing Project</h3>
                    <p className="text-xs text-lab-muted mt-1">Generating sequential wiring steps and Arduino code...</p>
                  </div>
                </div>
              )}

              {/* Breadboard Guide & Wire Suggestions & Code */}
              {!isGenerating && aiResult && (
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                  {/* Universal Hardware Simulation Component */}
                  <div id="temperature-led-simulator" className="lg:col-span-3">
                    <TemperatureLedSimulator
                      key={projectId}
                      projectKey={projectId}
                      intent={intent}
                      aiResult={aiResult}
                      selectedComponentIds={selectedPopularIds}
                      ledColors={ledColors}
                      componentCounts={componentCounts}
                      ruleConfig={ruleConfig}
                      customPinOverrides={customPinOverrides}
                      onUpdatePinOverrides={(newOverrides) => {
                        setCustomPinOverrides(prev => ({ ...prev, ...newOverrides }));
                      }}
                      burnedCode={burnedCode || aiResult.code}
                      lastBurnedTime={lastBurnedTime}
                      onReburnCode={() => {
                        const c = burnedCode || aiResult?.code;
                        if (c) handleBurnCodeToSimulator(c);
                      }}
                    />
                  </div>

                  {/* Sequential Physical Step-by-Step Connection Walkthrough */}
                  {aiResult.sequentialGuides && aiResult.sequentialGuides.length > 0 && (
                    <div className="lg:col-span-3">
                      <SequentialWiringWalkthrough
                        sequentialGuides={aiResult.sequentialGuides}
                        onUpdateGuides={(updated) => {
                          const updatedResult = { ...aiResult, sequentialGuides: updated };
                          setAiResult(updatedResult);
                          executeAutoSave(projectId, projectName, intent, selectedPopularIds, updatedResult, resistors, componentConnectionModes, componentCounts, ledColors, resistorValueCounts);
                        }}
                        onResetGuides={() => {
                          const refreshed = generateSchematicLocal(selectedPopularIds, intent, resistors, componentConnectionModes, componentCounts, ledColors, ruleConfig);
                          if (refreshed.sequentialGuides) {
                            const updatedResult = { ...aiResult, sequentialGuides: refreshed.sequentialGuides };
                            setAiResult(updatedResult);
                            executeAutoSave(projectId, projectName, intent, selectedPopularIds, updatedResult, resistors, componentConnectionModes, componentCounts, ledColors, resistorValueCounts);
                          }
                        }}
                      />
                    </div>
                  )}
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Pre-Built Starter Templates Library Modal */}
      <StarterTemplatesModal
        isOpen={isTemplatesModalOpen}
        onClose={() => setIsTemplatesModalOpen(false)}
        onSelectTemplate={handleLoadStarterTemplate}
        currentComponentsCount={selectedPopularIds.length}
      />

      {/* Visual Arduino Pin-Out Config Sidebar */}
      <PinOutConfigSidebar
        isOpen={isPinSidebarOpen}
        onClose={() => setIsPinSidebarOpen(false)}
        selectedComponentIds={selectedPopularIds}
        componentCounts={componentCounts}
        ledColors={ledColors}
        componentConnectionModes={componentConnectionModes}
        customPinOverrides={customPinOverrides}
        onUpdatePinOverrides={(newOverrides) => {
          setCustomPinOverrides(newOverrides);
        }}
        onResetToDefaults={() => {
          setCustomPinOverrides({});
        }}
      />

      {/* Share & QR Code Modal for Student Submissions */}
      <ShareProjectModal
        isOpen={isShareModalOpen}
        onClose={() => setIsShareModalOpen(false)}
        project={getCurrentProjectSnapshot()}
        ruleConfig={ruleConfig}
      />
    </div>
  );
}
