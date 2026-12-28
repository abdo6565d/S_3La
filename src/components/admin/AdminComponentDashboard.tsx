import React, { useState, useEffect, useMemo } from 'react';
import { 
  Cpu, Radio, Zap, Grid, BatteryCharging, Plus, Upload, Image as ImageIcon,
  Check, Trash2, Copy, FileText, Download, Code, ArrowRight, Sparkles,
  Sliders, Search, RefreshCw, Layers, Eye, Play, AlertCircle, HelpCircle,
  ExternalLink, ArrowLeft, ChevronRight, CheckCircle2, Shield, Crosshair,
  Activity
} from 'lucide-react';
import { 
  AdminComponentDefinition, 
  AdminComponentPin, 
  AdminPinType, 
  ComponentBehaviorType, 
  ComponentSignalType, 
  CommunicationProtocol,
  InteractiveSensorControlConfig,
  COMPONENT_DEFINITION_JSON_SCHEMA 
} from '../../types/adminComponent';
import { SensorInputControlConfigurator } from './SensorInputControlConfigurator';
import { WorkspaceCategory } from '../../types/circuitWorkspace';
import { 
  loadAllAdminComponents, 
  saveAdminComponent, 
  deleteAdminComponent, 
  duplicateAdminComponent, 
  resetAdminComponentsToDefaults,
  exportAdminComponentsJson,
  importAdminComponentsJson,
  subscribeAdminComponents 
} from '../../lib/adminComponentStore';
import { 
  SAMPLE_PRESET_COMPONENTS, 
  DHT11_SVG_DATA_URL, 
  OLED_SSD1306_SVG_DATA_URL, 
  PIR_SENSOR_SVG_DATA_URL, 
  SG90_SERVO_SVG_DATA_URL, 
  MQ2_SENSOR_SVG_DATA_URL 
} from '../../lib/sampleComponentPresets';
import { InteractivePinMappingTool } from './InteractivePinMappingTool';
import { cn } from '../../lib/utils';

interface AdminComponentDashboardProps {
  onNavigateToWorkspace?: (placedCustomDefId?: string) => void;
  onNavigateTab?: (tab: 'circuit-workspace' | 'wiring' | 'saved' | 'context' | 'activity') => void;
}

export const AdminComponentDashboard: React.FC<AdminComponentDashboardProps> = ({
  onNavigateToWorkspace,
  onNavigateTab
}) => {
  const [components, setComponents] = useState<AdminComponentDefinition[]>(loadAllAdminComponents);
  const [activeView, setActiveView] = useState<'catalog' | 'editor' | 'schema'>('catalog');
  const [searchQuery, setSearchQuery] = useState('');
  const [filterCategory, setFilterCategory] = useState<WorkspaceCategory | 'all'>('all');

  // Form State for Editing / Creating
  const [isEditingExisting, setIsEditingExisting] = useState(false);
  const [formId, setFormId] = useState('');
  const [formName, setFormName] = useState('');
  const [formCategory, setFormCategory] = useState<WorkspaceCategory>('sensors');
  const [formDescription, setFormDescription] = useState('');
  const [formImageUrl, setFormImageUrl] = useState('');
  const [formWidth, setFormWidth] = useState(150);
  const [formHeight, setFormHeight] = useState(160);

  // Behavioral Metadata
  const [behaviorType, setBehaviorType] = useState<ComponentBehaviorType>('input');
  const [signalType, setSignalType] = useState<ComponentSignalType>('digital');
  const [selectedProtocols, setSelectedProtocols] = useState<CommunicationProtocol[]>(['None/Standard']);
  const [operatingVoltage, setOperatingVoltage] = useState('5V');
  const [nominalCurrentMa, setNominalCurrentMa] = useState(20);
  const [dataBusProtocol, setDataBusProtocol] = useState<string>('I2C');
  const [multiOutputMappers, setMultiOutputMappers] = useState<Array<{
    id: string;
    functionName: string;
    label: string;
    unit: string;
    defaultValue: number;
    minValue: number;
    maxValue: number;
    step: number;
  }>>([]);
  const [codeSnippet, setCodeSnippet] = useState('');

  // Interactive Sensor Simulation Control Configuration
  const [sensorControl, setSensorControl] = useState<InteractiveSensorControlConfig>({
    enabled: true,
    widgetType: 'slider',
    label: 'Temperature & Humidity Sensor',
    description: 'Adjust temperature slider to simulate live sensor data stream',
    sliderConfig: {
      minValue: 0,
      maxValue: 50,
      defaultValue: 25,
      step: 0.5,
      unit: '°C'
    },
    signalMapping: {
      targetPinId: 'pin-data',
      signalFormat: 'calculated_digital',
      adcResolution: 1023,
      voltageScale: 5.0,
      codeFunctionName: 'dht.readTemperature()',
      variableBindingName: 'tempCelsius'
    }
  });

  // Pins state
  const [pins, setPins] = useState<AdminComponentPin[]>([]);

  // Feedback notifications
  const [notification, setNotification] = useState<{ message: string; type: 'success' | 'info' | 'error' } | null>(null);

  // Subscribe to store updates
  useEffect(() => {
    const unsubscribe = subscribeAdminComponents(() => {
      setComponents(loadAllAdminComponents());
    });
    return unsubscribe;
  }, []);

  const showNotification = (message: string, type: 'success' | 'info' | 'error' = 'success') => {
    setNotification({ message, type });
    setTimeout(() => setNotification(null), 3000);
  };

  // Initialize a new empty component
  const startNewComponent = () => {
    const newId = `custom-comp-${Date.now().toString(36)}`;
    const defaultPinSigId = `pin-${Date.now()}-2`;
    setFormId(newId);
    setFormName('New Sensor Module');
    setFormCategory('sensors');
    setFormDescription('Custom electronic module with configurable pin terminals.');
    setFormImageUrl(DHT11_SVG_DATA_URL);
    setFormWidth(150);
    setFormHeight(160);
    setBehaviorType('input');
    setSignalType('digital');
    setSelectedProtocols(['None/Standard']);
    setOperatingVoltage('5V');
    setNominalCurrentMa(20);
    setDataBusProtocol('I2C');
    setMultiOutputMappers([]);
    setCodeSnippet(`// Starter Arduino C++ snippet\nvoid setup() {\n  Serial.begin(9600);\n}\nvoid loop() {\n  // Read or drive component\n}`);
    setSensorControl({
      enabled: true,
      widgetType: 'slider',
      label: 'Sensor Input Range',
      description: 'Move slider to simulate physical environmental stimulus',
      sliderConfig: {
        minValue: 0,
        maxValue: 100,
        defaultValue: 25,
        step: 1,
        unit: 'cm'
      },
      signalMapping: {
        targetPinId: defaultPinSigId,
        signalFormat: 'calculated_digital',
        adcResolution: 1023,
        voltageScale: 5.0,
        codeFunctionName: 'readDistance()',
        variableBindingName: 'distance'
      }
    });
    setPins([
      {
        id: `pin-${Date.now()}-1`,
        name: 'VCC',
        label: 'VCC',
        type: 'power',
        x_percent: 25,
        y_percent: 88,
        description: 'Power +5V'
      },
      {
        id: defaultPinSigId,
        name: 'SIG',
        label: 'SIG',
        type: 'digital_out',
        x_percent: 50,
        y_percent: 88,
        description: 'Digital Signal Out'
      },
      {
        id: `pin-${Date.now()}-3`,
        name: 'GND',
        label: 'GND',
        type: 'ground',
        x_percent: 75,
        y_percent: 88,
        description: 'Ground 0V'
      }
    ]);
    setIsEditingExisting(false);
    setActiveView('editor');
  };

  // Open an existing component in the editor
  const editComponent = (comp: AdminComponentDefinition) => {
    setFormId(comp.id);
    setFormName(comp.name);
    setFormCategory(comp.category);
    setFormDescription(comp.description || '');
    setFormImageUrl(comp.imageUrl);
    setFormWidth(comp.width || 150);
    setFormHeight(comp.height || 160);
    setBehaviorType(comp.behavior?.type || 'input');
    setSignalType(comp.behavior?.signal || 'digital');
    setSelectedProtocols(comp.behavior?.protocols || ['None/Standard']);
    setOperatingVoltage(comp.behavior?.operatingVoltage || '5V');
    setNominalCurrentMa(comp.behavior?.nominalCurrentMa || 20);
    setDataBusProtocol(comp.behavior?.dataBusProtocol || 'I2C');
    setMultiOutputMappers(comp.behavior?.multiOutputMappers || []);
    setCodeSnippet(comp.behavior?.codeSnippet || '');
    setPins(comp.pins || []);

    // Load or initialize sensorControl
    if (comp.behavior?.sensorControl) {
      setSensorControl(comp.behavior.sensorControl);
    } else {
      setSensorControl({
        enabled: comp.category === 'sensors',
        widgetType: comp.category === 'sensors' ? 'slider' : 'none',
        label: `${comp.name} Simulation Control`,
        sliderConfig: {
          minValue: 0,
          maxValue: 100,
          defaultValue: 25,
          step: 1,
          unit: 'units'
        },
        signalMapping: {
          targetPinId: comp.pins?.[1]?.id || comp.pins?.[0]?.id || 'pin-out',
          signalFormat: 'calculated_digital',
          adcResolution: 1023,
          voltageScale: 5.0,
          codeFunctionName: 'readSensor()'
        }
      });
    }

    setIsEditingExisting(true);
    setActiveView('editor');
  };

  // Protocol toggle handler
  const toggleProtocol = (proto: CommunicationProtocol) => {
    setSelectedProtocols(prev => {
      if (prev.includes(proto)) {
        const next = prev.filter(p => p !== proto);
        return next.length === 0 ? ['None/Standard'] : next;
      } else {
        const next = prev.filter(p => p !== 'None/Standard');
        return [...next, proto];
      }
    });
  };

  // Image Upload File Handler
  const handleImageFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (event) => {
        const result = event.target?.result as string;
        setFormImageUrl(result);
        showNotification(`Uploaded transparent image asset: ${file.name}`, 'success');
      };
      reader.readAsDataURL(file);
    }
  };

  // Preset Template Chooser
  const loadPresetTemplate = (presetUrl: string, presetName: string, category: WorkspaceCategory) => {
    setFormImageUrl(presetUrl);
    setFormCategory(category);
    // Find preset to copy sensorControl and pins if available
    const preset = SAMPLE_PRESET_COMPONENTS.find(p => p.imageUrl === presetUrl);
    if (preset) {
      if (preset.behavior?.sensorControl) {
        setSensorControl(preset.behavior.sensorControl);
      }
      if (preset.pins && preset.pins.length > 0) {
        setPins(preset.pins);
      }
      if (preset.width) setFormWidth(preset.width);
      if (preset.height) setFormHeight(preset.height);
      if (preset.behavior?.operatingVoltage) setOperatingVoltage(preset.behavior.operatingVoltage);
      if (preset.behavior?.protocols) setSelectedProtocols(preset.behavior.protocols);
      if (preset.behavior?.codeSnippet) setCodeSnippet(preset.behavior.codeSnippet);
    }
    showNotification(`Loaded asset template: ${presetName}`, 'info');
  };

  // Save the component to storage
  const handleSaveComponent = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!formName.trim()) {
      showNotification('Component name is required.', 'error');
      return;
    }
    if (!formImageUrl) {
      showNotification('Component image asset is required.', 'error');
      return;
    }
    if (pins.length === 0) {
      showNotification('Please place at least one connection pin terminal on the image.', 'error');
      return;
    }

    const newDef: AdminComponentDefinition = {
      id: formId || `custom-${formName.toLowerCase().replace(/[^a-z0-9]/g, '-')}-${Date.now().toString(36)}`,
      name: formName.trim(),
      category: formCategory,
      imageUrl: formImageUrl,
      description: formDescription.trim(),
      width: formWidth,
      height: formHeight,
      behavior: {
        type: behaviorType,
        signal: signalType,
        protocols: selectedProtocols,
        operatingVoltage,
        nominalCurrentMa,
        dataBusProtocol,
        multiOutputMappers: multiOutputMappers.length > 0 ? multiOutputMappers : undefined,
        codeSnippet,
        sensorControl: sensorControl.enabled ? sensorControl : undefined
      },
      pins,
      createdAt: isEditingExisting ? (components.find(c => c.id === formId)?.createdAt || new Date().toISOString()) : new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    saveAdminComponent(newDef);
    showNotification(`Component "${newDef.name}" saved successfully to system catalog!`, 'success');
    setActiveView('catalog');
  };

  // Test Component in Live Canvas
  const handleTestInCanvas = () => {
    handleSaveComponent();
    if (onNavigateToWorkspace) {
      onNavigateToWorkspace(formId);
    } else if (onNavigateTab) {
      onNavigateTab('circuit-workspace');
    }
  };

  // Filter components
  const filteredComponents = useMemo(() => {
    return components.filter(c => {
      const matchesCategory = filterCategory === 'all' || c.category === filterCategory;
      const q = searchQuery.toLowerCase().trim();
      if (!q) return matchesCategory;
      const matchesQuery = 
        c.name.toLowerCase().includes(q) ||
        c.description?.toLowerCase().includes(q) ||
        c.pins?.some(p => p.name.toLowerCase().includes(q)) ||
        c.behavior?.protocols?.some(pr => pr.toLowerCase().includes(q));
      return matchesCategory && matchesQuery;
    });
  }, [components, filterCategory, searchQuery]);

  // JSON Export Handler
  const handleExportJSON = () => {
    const jsonStr = exportAdminComponentsJson();
    const blob = new Blob([jsonStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `steam_lab_custom_components_${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showNotification('Exported component schema catalog to JSON!', 'success');
  };

  // JSON Import Handler
  const handleImportJSON = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (event) => {
        const content = event.target?.result as string;
        const res = importAdminComponentsJson(content);
        if (res.success) {
          showNotification(`Successfully imported ${res.count} component definition(s)!`, 'success');
          setComponents(loadAllAdminComponents());
        } else {
          showNotification(`Import failed: ${res.error}`, 'error');
        }
      };
      reader.readAsText(file);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col select-none">
      {/* Top Header */}
      <header className="h-16 bg-slate-900 border-b border-slate-800 px-6 flex items-center justify-between sticky top-0 z-40">
        <div className="flex items-center gap-4">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-500 via-sky-500 to-emerald-500 flex items-center justify-center shadow-lg shadow-indigo-500/20 text-white font-black">
            <Shield className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-base font-extrabold tracking-tight text-white">
                STEAM LAB
              </h1>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-950 text-indigo-400 border border-indigo-800 uppercase tracking-wider">
                Admin Studio
              </span>
            </div>
            <p className="text-xs text-slate-400">
              Component Creator &amp; Interactive Pin Mapping Tool
            </p>
          </div>
        </div>

        {/* View Navigation Tabs & Return Button */}
        <div className="flex items-center gap-3">
          <div className="flex items-center bg-slate-950 p-1 rounded-xl border border-slate-800 text-xs">
            <button
              onClick={() => setActiveView('catalog')}
              className={cn(
                "px-3 py-1.5 rounded-lg font-medium transition-all flex items-center gap-1.5",
                activeView === 'catalog' 
                  ? "bg-slate-800 text-white shadow-sm font-bold" 
                  : "text-slate-400 hover:text-slate-200"
              )}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Catalog ({components.length})</span>
            </button>
            <button
              onClick={() => {
                if (activeView !== 'editor') startNewComponent();
              }}
              className={cn(
                "px-3 py-1.5 rounded-lg font-medium transition-all flex items-center gap-1.5",
                activeView === 'editor' 
                  ? "bg-indigo-600 text-white shadow-sm font-bold" 
                  : "text-slate-400 hover:text-slate-200"
              )}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{isEditingExisting ? 'Edit Component' : 'New Component'}</span>
            </button>
            <button
              onClick={() => setActiveView('schema')}
              className={cn(
                "px-3 py-1.5 rounded-lg font-medium transition-all flex items-center gap-1.5",
                activeView === 'schema' 
                  ? "bg-slate-800 text-white shadow-sm font-bold" 
                  : "text-slate-400 hover:text-slate-200"
              )}
            >
              <Code className="w-3.5 h-3.5" />
              <span>JSON Schema</span>
            </button>
          </div>

          <div className="h-6 w-px bg-slate-800" />

          {/* Quick Return to Workspace */}
          <button
            onClick={() => {
              if (onNavigateToWorkspace) onNavigateToWorkspace();
              else if (onNavigateTab) onNavigateTab('circuit-workspace');
            }}
            className="flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-white text-xs font-semibold shadow-md shadow-sky-500/20 transition-all"
            title="Return to the Interactive Circuit Workspace"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Workspace Canvas</span>
          </button>
        </div>
      </header>

      {/* Toast Notification Banner */}
      {notification && (
        <div className={cn(
          "py-2 px-4 text-xs font-semibold text-center border-b transition-all flex items-center justify-center gap-2",
          notification.type === 'success' ? "bg-emerald-950/80 text-emerald-300 border-emerald-800" :
          notification.type === 'error' ? "bg-rose-950/80 text-rose-300 border-rose-800" :
          "bg-sky-950/80 text-sky-300 border-sky-800"
        )}>
          <CheckCircle2 className="w-4 h-4" />
          <span>{notification.message}</span>
        </div>
      )}

      {/* Main Content Area */}
      <main className="flex-1 p-6 max-w-7xl mx-auto w-full">
        {/* VIEW 1: COMPONENT CATALOG */}
        {activeView === 'catalog' && (
          <div className="space-y-6">
            {/* Top Metrics Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4">
                <span className="text-[11px] text-slate-400 font-medium uppercase tracking-wider">Total Components</span>
                <div className="flex items-baseline justify-between mt-1">
                  <span className="text-2xl font-black text-white">{components.length}</span>
                  <span className="text-xs text-sky-400 font-medium">Dynamic Registry</span>
                </div>
              </div>

              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4">
                <span className="text-[11px] text-slate-400 font-medium uppercase tracking-wider">Total Pin Terminals</span>
                <div className="flex items-baseline justify-between mt-1">
                  <span className="text-2xl font-black text-emerald-400">
                    {components.reduce((acc, c) => acc + (c.pins?.length || 0), 0)}
                  </span>
                  <span className="text-xs text-slate-400">Relative Mapped</span>
                </div>
              </div>

              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4">
                <span className="text-[11px] text-slate-400 font-medium uppercase tracking-wider">Communication Buses</span>
                <div className="flex items-baseline justify-between mt-1">
                  <span className="text-2xl font-black text-purple-400">I2C / SPI / UART</span>
                  <span className="text-xs text-slate-400">Physics Bound</span>
                </div>
              </div>

              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 flex items-center justify-between">
                <div>
                  <span className="text-[11px] text-slate-400 font-medium uppercase tracking-wider">Quick Actions</span>
                  <div className="text-xs text-slate-300 font-semibold mt-1">Backup &amp; Restore</div>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={handleExportJSON}
                    className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-colors"
                    title="Export all components as JSON"
                  >
                    <Download className="w-4 h-4" />
                  </button>
                  <label
                    className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-colors cursor-pointer"
                    title="Import components from JSON"
                  >
                    <Upload className="w-4 h-4" />
                    <input type="file" accept=".json" onChange={handleImportJSON} className="hidden" />
                  </label>
                  <button
                    onClick={() => {
                      if (confirm('Reset custom components back to system default presets?')) {
                        resetAdminComponentsToDefaults();
                        showNotification('Reset component catalog to defaults.', 'info');
                      }
                    }}
                    className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-colors"
                    title="Reset to factory sample presets"
                  >
                    <RefreshCw className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>

            {/* Filter Bar & Add Button */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-4 bg-slate-900/60 p-3 rounded-2xl border border-slate-800">
              <div className="flex items-center gap-2 w-full sm:w-auto">
                <div className="relative flex-1 sm:w-64">
                  <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
                  <input
                    type="text"
                    placeholder="Search by name, protocol, pin..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-9 pr-3 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-sky-500"
                  />
                </div>

                {/* Category Filter Pills */}
                <div className="hidden md:flex items-center gap-1 bg-slate-950 p-1 rounded-xl border border-slate-800 text-xs">
                  {(['all', 'microcontrollers', 'sensors', 'output', 'basic', 'power'] as const).map(cat => (
                    <button
                      key={cat}
                      onClick={() => setFilterCategory(cat)}
                      className={cn(
                        "px-2.5 py-1 rounded-lg capitalize transition-colors text-[11px]",
                        filterCategory === cat 
                          ? "bg-slate-800 text-white font-bold" 
                          : "text-slate-400 hover:text-slate-200"
                      )}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              </div>

              <button
                onClick={startNewComponent}
                className="w-full sm:w-auto px-4 py-2 rounded-xl bg-gradient-to-r from-indigo-500 to-sky-500 hover:from-indigo-400 hover:to-sky-400 text-white text-xs font-bold shadow-lg shadow-indigo-500/20 flex items-center justify-center gap-2 transition-all"
              >
                <Plus className="w-4 h-4" />
                <span>Create New Component</span>
              </button>
            </div>

            {/* Components Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {filteredComponents.map(comp => {
                return (
                  <div
                    key={comp.id}
                    className="bg-slate-900 border border-slate-800 hover:border-slate-700 rounded-2xl p-4 flex flex-col justify-between transition-all group shadow-md hover:shadow-xl"
                  >
                    <div>
                      {/* Top Header Row with Category badge */}
                      <div className="flex items-start justify-between gap-2 mb-3">
                        <div className="flex items-center gap-2">
                          <span className={cn(
                            "px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border",
                            comp.category === 'sensors' ? "bg-emerald-950 text-emerald-400 border-emerald-800" :
                            comp.category === 'output' ? "bg-amber-950 text-amber-400 border-amber-800" :
                            comp.category === 'microcontrollers' ? "bg-sky-950 text-sky-400 border-sky-800" :
                            "bg-slate-800 text-slate-300 border-slate-700"
                          )}>
                            {comp.category}
                          </span>
                          {comp.isBuiltinTemplate && (
                            <span className="text-[10px] bg-slate-800 text-slate-400 px-1.5 py-0.5 rounded">
                              Preset
                            </span>
                          )}
                        </div>

                        {/* Quick Action Buttons */}
                        <div className="flex items-center gap-1 opacity-80 group-hover:opacity-100 transition-opacity">
                          <button
                            onClick={() => {
                              duplicateAdminComponent(comp.id);
                              showNotification(`Duplicated ${comp.name}`, 'info');
                            }}
                            className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-white"
                            title="Duplicate component"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => {
                              if (confirm(`Delete component "${comp.name}"?`)) {
                                deleteAdminComponent(comp.id);
                                showNotification(`Deleted ${comp.name}`, 'info');
                              }
                            }}
                            className="p-1.5 rounded-lg hover:bg-rose-500/20 text-slate-400 hover:text-rose-400"
                            title="Delete component"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Image Preview Box with Pin Terminals Overlay */}
                      <div className="h-40 bg-slate-950/70 rounded-xl border border-slate-800/80 p-3 flex items-center justify-center relative overflow-hidden mb-3">
                        <img
                          src={comp.imageUrl}
                          alt={comp.name}
                          className="max-h-32 max-w-full object-contain filter drop-shadow select-none pointer-events-none"
                        />
                        {/* Tiny Pin Indicators overlay */}
                        {comp.pins?.map(p => (
                          <div
                            key={p.id}
                            className={cn(
                              "w-2.5 h-2.5 rounded-full absolute -translate-x-1/2 -translate-y-1/2 border border-slate-900 pointer-events-none shadow-sm",
                              p.type === 'power' ? "bg-red-500" :
                              p.type === 'ground' ? "bg-slate-700" :
                              p.type === 'communication' ? "bg-purple-500" :
                              p.type === 'analog_in' ? "bg-emerald-400" : "bg-sky-400"
                            )}
                            style={{
                              left: `${p.x_percent}%`,
                              top: `${p.y_percent}%`
                            }}
                            title={p.name}
                          />
                        ))}
                      </div>

                      {/* Title & Description */}
                      <h3 className="font-bold text-sm text-white mb-1 group-hover:text-sky-400 transition-colors">
                        {comp.name}
                      </h3>
                      <p className="text-xs text-slate-400 line-clamp-2 mb-3">
                        {comp.description || 'No description provided.'}
                      </p>

                      {/* Behavioral Badges */}
                      <div className="flex flex-wrap gap-1.5 mb-3 text-[10px] font-mono">
                        <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-300">
                          {comp.behavior?.type?.toUpperCase()}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-300">
                          {comp.behavior?.signal?.toUpperCase()}
                        </span>
                        {comp.behavior?.protocols?.map(pr => (
                          <span key={pr} className="px-2 py-0.5 rounded bg-indigo-950/80 text-indigo-300 border border-indigo-800/60">
                            {pr}
                          </span>
                        ))}
                        <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-400">
                          {comp.behavior?.operatingVoltage || '5V'}
                        </span>
                        {comp.behavior?.sensorControl?.enabled && (
                          <span className="px-2 py-0.5 rounded bg-emerald-950/80 text-emerald-300 border border-emerald-800/60 font-semibold flex items-center gap-1">
                            <Activity className="w-2.5 h-2.5" />
                            <span>
                              {comp.behavior.sensorControl.widgetType === 'slider' && `Slider (${comp.behavior.sensorControl.sliderConfig?.minValue ?? 0}-${comp.behavior.sensorControl.sliderConfig?.maxValue ?? 100}${comp.behavior.sensorControl.sliderConfig?.unit ? ` ${comp.behavior.sensorControl.sliderConfig.unit}` : ''})`}
                              {comp.behavior.sensorControl.widgetType === 'toggle' && 'Toggle (HIGH/LOW)'}
                              {comp.behavior.sensorControl.widgetType === 'numerical' && `Num Input (${comp.behavior.sensorControl.numericalConfig?.unit || ''})`}
                              {comp.behavior.sensorControl.widgetType === 'dropdown' && `Dropdown (${comp.behavior.sensorControl.dropdownConfig?.options?.length || 0} States)`}
                            </span>
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Bottom Action Footer */}
                    <div className="pt-3 border-t border-slate-800/80 flex items-center justify-between gap-2">
                      <div className="text-[11px] text-slate-400 flex items-center gap-1.5 font-medium">
                        <span className="w-2 h-2 rounded-full bg-emerald-400" />
                        <span>{comp.pins?.length || 0} Pins Defined</span>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          onClick={() => editComponent(comp)}
                          className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold transition-colors"
                        >
                          Edit &amp; Map Pins
                        </button>
                        <button
                          onClick={() => {
                            if (onNavigateToWorkspace) onNavigateToWorkspace(comp.id);
                            else if (onNavigateTab) onNavigateTab('circuit-workspace');
                          }}
                          className="p-1.5 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 text-sky-400 hover:text-sky-300 transition-colors"
                          title="Place and test component in interactive workspace"
                        >
                          <Play className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* VIEW 2: COMPONENT CREATOR & PIN MAPPING STUDIO */}
        {activeView === 'editor' && (
          <form onSubmit={handleSaveComponent} className="space-y-6">
            {/* Top Studio Title & Action Bar */}
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-4 border-b border-slate-800">
              <div>
                <button
                  type="button"
                  onClick={() => setActiveView('catalog')}
                  className="text-xs text-sky-400 hover:text-sky-300 flex items-center gap-1 mb-1 font-medium"
                >
                  <ArrowLeft className="w-3 h-3" />
                  <span>Back to Component Library</span>
                </button>
                <h2 className="text-xl font-extrabold text-white flex items-center gap-2">
                  {isEditingExisting ? `Editing Component: ${formName}` : 'Add New Electronic Component'}
                  <span className="text-xs font-mono font-normal text-slate-400 bg-slate-900 px-2 py-0.5 rounded border border-slate-800">
                    ID: {formId}
                  </span>
                </h2>
              </div>

              <div className="flex items-center gap-2 w-full sm:w-auto">
                <button
                  type="button"
                  onClick={() => setActiveView('catalog')}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-400 hover:bg-slate-800 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold shadow-md shadow-indigo-600/20 transition-all flex items-center gap-1.5"
                >
                  <Check className="w-4 h-4" />
                  <span>Save Definition</span>
                </button>
                <button
                  type="button"
                  onClick={handleTestInCanvas}
                  className="px-4 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-white text-xs font-bold shadow-md shadow-sky-500/20 transition-all flex items-center gap-1.5"
                  title="Save and instantly place this component onto the interactive canvas"
                >
                  <Play className="w-4 h-4" />
                  <span>Test on Canvas</span>
                </button>
              </div>
            </div>

            {/* Split Grid: Left Form Controls (5 cols) & Right Pin Editor (7 cols) */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* LEFT COLUMN: Metadata & Behavioral Configurations (5 cols) */}
              <div className="lg:col-span-5 space-y-5">
                {/* 1. Component Image Asset */}
                <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-3">
                  <h3 className="font-bold text-xs text-white uppercase tracking-wider flex items-center gap-2">
                    <ImageIcon className="w-4 h-4 text-sky-400" />
                    1. Real Component Image Asset (PNG / SVG)
                  </h3>

                  <div className="space-y-2">
                    {/* File Upload Dropzone */}
                    <label className="block border-2 border-dashed border-slate-700 hover:border-sky-500 rounded-xl p-4 text-center cursor-pointer transition-colors bg-slate-950/60">
                      <Upload className="w-6 h-6 mx-auto mb-1 text-sky-400" />
                      <span className="text-xs font-semibold text-slate-200 block">
                        Upload Transparent PNG or SVG
                      </span>
                      <span className="text-[11px] text-slate-500 block mt-0.5">
                        Drag and drop or browse local files
                      </span>
                      <input
                        type="file"
                        accept="image/png,image/svg+xml,image/webp,image/jpeg"
                        onChange={handleImageFileUpload}
                        className="hidden"
                      />
                    </label>

                    {/* Quick Preset Asset Gallery */}
                    <div>
                      <span className="text-[10px] text-slate-400 font-semibold block mb-1.5">
                        Or pick from built-in electronics SVG templates:
                      </span>
                      <div className="grid grid-cols-5 gap-1.5">
                        <button
                          type="button"
                          onClick={() => loadPresetTemplate(DHT11_SVG_DATA_URL, 'DHT11 Sensor', 'sensors')}
                          className="p-1 rounded-lg bg-slate-950 border border-slate-800 hover:border-sky-500 transition-colors flex flex-col items-center"
                          title="DHT11 Temp & Humidity"
                        >
                          <img src={DHT11_SVG_DATA_URL} alt="DHT11" className="h-7 object-contain" />
                          <span className="text-[9px] font-mono text-slate-400 mt-1">DHT11</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => loadPresetTemplate(OLED_SSD1306_SVG_DATA_URL, 'SSD1306 OLED', 'output')}
                          className="p-1 rounded-lg bg-slate-950 border border-slate-800 hover:border-sky-500 transition-colors flex flex-col items-center"
                          title="SSD1306 OLED Display"
                        >
                          <img src={OLED_SSD1306_SVG_DATA_URL} alt="OLED" className="h-7 object-contain" />
                          <span className="text-[9px] font-mono text-slate-400 mt-1">OLED</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => loadPresetTemplate(PIR_SENSOR_SVG_DATA_URL, 'PIR Motion', 'sensors')}
                          className="p-1 rounded-lg bg-slate-950 border border-slate-800 hover:border-sky-500 transition-colors flex flex-col items-center"
                          title="HC-SR501 PIR Motion"
                        >
                          <img src={PIR_SENSOR_SVG_DATA_URL} alt="PIR" className="h-7 object-contain" />
                          <span className="text-[9px] font-mono text-slate-400 mt-1">PIR</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => loadPresetTemplate(SG90_SERVO_SVG_DATA_URL, 'SG90 Servo', 'output')}
                          className="p-1 rounded-lg bg-slate-950 border border-slate-800 hover:border-sky-500 transition-colors flex flex-col items-center"
                          title="SG90 Micro Servo"
                        >
                          <img src={SG90_SERVO_SVG_DATA_URL} alt="Servo" className="h-7 object-contain" />
                          <span className="text-[9px] font-mono text-slate-400 mt-1">Servo</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => loadPresetTemplate(MQ2_SENSOR_SVG_DATA_URL, 'MQ2 Gas Sensor', 'sensors')}
                          className="p-1 rounded-lg bg-slate-950 border border-slate-800 hover:border-sky-500 transition-colors flex flex-col items-center"
                          title="MQ-2 Gas Sensor"
                        >
                          <img src={MQ2_SENSOR_SVG_DATA_URL} alt="MQ2" className="h-7 object-contain" />
                          <span className="text-[9px] font-mono text-slate-400 mt-1">MQ-2</span>
                        </button>
                      </div>
                    </div>
                  </div>
                </div>

                {/* 2. Basic Details Form */}
                <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-3">
                  <h3 className="font-bold text-xs text-white uppercase tracking-wider flex items-center gap-2">
                    <FileText className="w-4 h-4 text-sky-400" />
                    2. Basic Component Specifications
                  </h3>

                  <div className="space-y-3 text-xs">
                    <div>
                      <label className="block text-slate-300 font-semibold mb-1">
                        Component Name *
                      </label>
                      <input
                        type="text"
                        required
                        value={formName}
                        onChange={(e) => setFormName(e.target.value)}
                        placeholder="e.g. DHT11 Humidity & Temp Sensor"
                        className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-white font-medium focus:border-sky-500"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-slate-300 font-semibold mb-1">
                          Category *
                        </label>
                        <select
                          value={formCategory}
                          onChange={(e) => setFormCategory(e.target.value as WorkspaceCategory)}
                          className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-2 text-white capitalize focus:border-sky-500"
                        >
                          <option value="microcontrollers">Microcontrollers</option>
                          <option value="sensors">Sensors</option>
                          <option value="output">Output Actuators</option>
                          <option value="basic">Basic Components</option>
                          <option value="power">Power Supplies</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-slate-300 font-semibold mb-1">
                          Operating Voltage
                        </label>
                        <select
                          value={operatingVoltage}
                          onChange={(e) => setOperatingVoltage(e.target.value)}
                          className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-2 text-white focus:border-sky-500"
                        >
                          <option value="3.3V">3.3V DC</option>
                          <option value="5V">5V DC (Standard TTL)</option>
                          <option value="3.3V-5V">3.3V - 5V Dual Logic</option>
                          <option value="9V">9V DC</option>
                          <option value="12V">12V DC</option>
                        </select>
                      </div>
                    </div>

                    <div>
                      <label className="block text-slate-300 font-semibold mb-1">
                        Description &amp; Educational Context
                      </label>
                      <textarea
                        rows={2}
                        value={formDescription}
                        onChange={(e) => setFormDescription(e.target.value)}
                        placeholder="Brief summary of how students wire and interact with this component."
                        className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-white focus:border-sky-500"
                      />
                    </div>

                    {/* Dimensions footprint on canvas */}
                    <div className="grid grid-cols-2 gap-3 pt-1">
                      <div>
                        <label className="block text-slate-300 font-semibold mb-1">
                          Canvas Width (px)
                        </label>
                        <input
                          type="number"
                          min="80"
                          max="400"
                          value={formWidth}
                          onChange={(e) => setFormWidth(parseInt(e.target.value) || 140)}
                          className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 font-mono text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-slate-300 font-semibold mb-1">
                          Canvas Height (px)
                        </label>
                        <input
                          type="number"
                          min="60"
                          max="400"
                          value={formHeight}
                          onChange={(e) => setFormHeight(parseInt(e.target.value) || 120)}
                          className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 font-mono text-white"
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {/* 3. Behavioral Metadata Configuration */}
                <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-3">
                  <h3 className="font-bold text-xs text-white uppercase tracking-wider flex items-center gap-2">
                    <Sliders className="w-4 h-4 text-sky-400" />
                    3. Behavioral Physics &amp; Signal Configuration
                  </h3>

                  <div className="space-y-3 text-xs">
                    {/* Direction Toggle */}
                    <div>
                      <label className="block text-slate-300 font-semibold mb-1.5">
                        Signal Direction (Input / Output)
                      </label>
                      <div className="grid grid-cols-3 gap-2">
                        {(['input', 'output', 'bidirectional'] as const).map(dir => (
                          <button
                            key={dir}
                            type="button"
                            onClick={() => setBehaviorType(dir)}
                            className={cn(
                              "py-1.5 rounded-lg border text-xs font-semibold capitalize transition-all",
                              behaviorType === dir 
                                ? "bg-indigo-600 border-indigo-500 text-white shadow-sm" 
                                : "bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200"
                            )}
                          >
                            {dir}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Signal Domain (Digital / Analog / Mixed) */}
                    <div>
                      <label className="block text-slate-300 font-semibold mb-1.5">
                        Signal Domain
                      </label>
                      <div className="grid grid-cols-3 gap-2">
                        {(['digital', 'analog', 'mixed'] as const).map(sig => (
                          <button
                            key={sig}
                            type="button"
                            onClick={() => setSignalType(sig)}
                            className={cn(
                              "py-1.5 rounded-lg border text-xs font-semibold capitalize transition-all",
                              signalType === sig 
                                ? "bg-sky-600 border-sky-500 text-white shadow-sm" 
                                : "bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200"
                            )}
                          >
                            {sig}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Communication Protocols Multi-Select */}
                    <div>
                      <label className="block text-slate-300 font-semibold mb-1.5">
                        Communication Protocols (Multi-Select)
                      </label>
                      <div className="flex flex-wrap gap-1.5">
                        {(['None/Standard', 'I2C', 'SPI', 'UART', 'PWM', 'OneWire', 'Analog/ADC'] as CommunicationProtocol[]).map(proto => {
                          const isSelected = selectedProtocols.includes(proto);
                          return (
                            <button
                              key={proto}
                              type="button"
                              onClick={() => toggleProtocol(proto)}
                              className={cn(
                                "px-2.5 py-1 rounded-lg border text-[11px] font-mono font-medium transition-all flex items-center gap-1",
                                isSelected 
                                  ? "bg-purple-600/30 border-purple-500 text-purple-300 font-bold" 
                                  : "bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-700"
                              )}
                            >
                              {isSelected && <Check className="w-3 h-3 text-purple-400" />}
                              <span>{proto}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Data Bus Protocol */}
                    <div>
                      <label className="block text-slate-300 font-semibold mb-1.5">
                        Data Bus Protocol (e.g., I2C, SPI, Multiplexed Bus)
                      </label>
                      <input
                        type="text"
                        value={dataBusProtocol}
                        onChange={(e) => setDataBusProtocol(e.target.value)}
                        placeholder="e.g. I2C (0x68 / 0x1E / 0x77)"
                        className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-white font-mono text-xs focus:border-sky-500"
                      />
                    </div>

                    {/* Multi-Output Sensor Function Mappers */}
                    <div className="pt-2 border-t border-slate-800">
                      <div className="flex items-center justify-between mb-2">
                        <label className="text-slate-300 font-semibold flex items-center gap-1.5">
                          <Activity className="w-3.5 h-3.5 text-purple-400" />
                          Multi-Output Function Mappers (e.g. GY-87)
                        </label>
                        <button
                          type="button"
                          onClick={() => {
                            const newId = `out-${Date.now()}`;
                            setMultiOutputMappers(prev => [
                              ...prev,
                              {
                                id: newId,
                                functionName: `getDataFromCustomSensor_Value`,
                                label: 'Custom Output',
                                unit: 'units',
                                defaultValue: 0,
                                minValue: -100,
                                maxValue: 100,
                                step: 1
                              }
                            ]);
                          }}
                          className="px-2 py-1 bg-purple-600/30 border border-purple-500 text-purple-300 rounded-lg text-[11px] font-semibold hover:bg-purple-600/50 flex items-center gap-1"
                        >
                          <Plus className="w-3 h-3" /> Add Output Function
                        </button>
                      </div>
                      <p className="text-[11px] text-slate-400 mb-2">
                        Define separate C++ helper functions that students can call in their code (e.g. <code className="text-sky-300 font-mono">getDataFromGY87_Acceleration()</code>).
                      </p>

                      <div className="space-y-2">
                        {multiOutputMappers.map((mapper) => (
                          <div key={mapper.id} className="bg-slate-950 border border-slate-800 rounded-xl p-3 space-y-2">
                            <div className="flex items-center justify-between gap-2">
                              <input
                                type="text"
                                value={mapper.functionName}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setMultiOutputMappers(prev => prev.map(m => m.id === mapper.id ? { ...m, functionName: val } : m));
                                }}
                                placeholder="C++ Function Name (e.g. getDataFromGY87_Acceleration)"
                                className="flex-1 bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-sky-300 font-mono text-xs"
                              />
                              <button
                                type="button"
                                onClick={() => setMultiOutputMappers(prev => prev.filter(m => m.id !== mapper.id))}
                                className="p-1.5 text-rose-400 hover:bg-rose-500/10 rounded-lg"
                                title="Remove Function"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                              <input
                                type="text"
                                value={mapper.label}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setMultiOutputMappers(prev => prev.map(m => m.id === mapper.id ? { ...m, label: val } : m));
                                }}
                                placeholder="Label (e.g. Acceleration)"
                                className="bg-slate-900 border border-slate-800 rounded-lg px-2 py-1 text-white text-[11px]"
                              />
                              <input
                                type="text"
                                value={mapper.unit}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setMultiOutputMappers(prev => prev.map(m => m.id === mapper.id ? { ...m, unit: val } : m));
                                }}
                                placeholder="Unit (e.g. m/s²)"
                                className="bg-slate-900 border border-slate-800 rounded-lg px-2 py-1 text-white text-[11px]"
                              />
                              <input
                                type="number"
                                value={mapper.defaultValue}
                                onChange={(e) => {
                                  const val = parseFloat(e.target.value) || 0;
                                  setMultiOutputMappers(prev => prev.map(m => m.id === mapper.id ? { ...m, defaultValue: val } : m));
                                }}
                                placeholder="Default Value"
                                className="bg-slate-900 border border-slate-800 rounded-lg px-2 py-1 text-white text-[11px]"
                              />
                              <div className="flex gap-1">
                                <input
                                  type="number"
                                  value={mapper.minValue}
                                  onChange={(e) => {
                                    const val = parseFloat(e.target.value) || 0;
                                    setMultiOutputMappers(prev => prev.map(m => m.id === mapper.id ? { ...m, minValue: val } : m));
                                  }}
                                  placeholder="Min"
                                  className="w-1/2 bg-slate-900 border border-slate-800 rounded-lg px-1.5 py-1 text-white text-[11px]"
                                />
                                <input
                                  type="number"
                                  value={mapper.maxValue}
                                  onChange={(e) => {
                                    const val = parseFloat(e.target.value) || 0;
                                    setMultiOutputMappers(prev => prev.map(m => m.id === mapper.id ? { ...m, maxValue: val } : m));
                                  }}
                                  placeholder="Max"
                                  className="w-1/2 bg-slate-900 border border-slate-800 rounded-lg px-1.5 py-1 text-white text-[11px]"
                                />
                              </div>
                            </div>
                          </div>
                        ))}
                        {multiOutputMappers.length === 0 && (
                          <div className="text-center py-3 bg-slate-950/40 border border-dashed border-slate-800 rounded-xl text-slate-500 text-[11px]">
                            No multi-output functions configured. Click "Add Output Function" to add methods like <code className="text-slate-400">getDataFromGY87_Acceleration()</code>.
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                {/* 4. Interactive Simulation Control & Signal Mapping Section */}
                <SensorInputControlConfigurator
                  pins={pins}
                  config={sensorControl}
                  onChange={setSensorControl}
                  operatingVoltage={operatingVoltage}
                />
              </div>

              {/* RIGHT COLUMN: Visual Interactive Pin Mapping Tool (7 cols) */}
              <div className="lg:col-span-7 space-y-4">
                <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4">
                  <div className="flex items-center justify-between mb-3">
                    <div>
                      <h3 className="font-bold text-xs text-white uppercase tracking-wider flex items-center gap-2">
                        <Crosshair className="w-4 h-4 text-sky-400" />
                        Interactive Pin Placement Canvas
                      </h3>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        Click on the image terminals to anchor connection pins. The coordinates will be automatically saved as relative percentages.
                      </p>
                    </div>

                    <div className="text-right">
                      <span className="text-[10px] text-slate-400 block font-mono">
                        Active Footprint: {formWidth} × {formHeight} px
                      </span>
                    </div>
                  </div>

                  {/* Render Visual Pin Mapping Tool */}
                  <InteractivePinMappingTool
                    imageUrl={formImageUrl}
                    pins={pins}
                    onChangePins={setPins}
                    componentWidth={formWidth}
                    componentHeight={formHeight}
                  />
                </div>

                {/* Educational Code Logic Preview */}
                <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-bold text-slate-200 flex items-center gap-2">
                      <Code className="w-4 h-4 text-emerald-400" />
                      Starter Arduino C++ / Python Microcontroller Code
                    </span>
                    <span className="text-[10px] text-slate-500">Embedded with Component</span>
                  </div>
                  <textarea
                    rows={4}
                    value={codeSnippet}
                    onChange={(e) => setCodeSnippet(e.target.value)}
                    placeholder="// Starter code executed when this component is wired to Arduino or ESP32"
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2.5 font-mono text-[11px] text-slate-300 leading-relaxed focus:border-sky-500"
                  />
                </div>
              </div>
            </div>
          </form>
        )}

        {/* VIEW 3: MODULAR JSON SCHEMA & API INSPECTOR */}
        {activeView === 'schema' && (
          <div className="space-y-6">
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h3 className="text-base font-bold text-white flex items-center gap-2">
                    <Code className="w-5 h-5 text-sky-400" />
                    Modular JSON Schema Specification
                  </h3>
                  <p className="text-xs text-slate-400 mt-1">
                    Standardized data structure defining electronics component models, behavioral physics, and relative pin mappings.
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => {
                      navigator.clipboard.writeText(JSON.stringify(COMPONENT_DEFINITION_JSON_SCHEMA, null, 2));
                      showNotification('Copied JSON Schema to clipboard!', 'success');
                    }}
                    className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold flex items-center gap-1.5"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copy Schema</span>
                  </button>
                  <button
                    onClick={handleExportJSON}
                    className="px-3 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-white text-xs font-semibold flex items-center gap-1.5 shadow-md shadow-sky-500/20"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Export Full Library</span>
                  </button>
                </div>
              </div>

              {/* Pretty JSON Viewer */}
              <pre className="bg-slate-950 p-4 rounded-xl border border-slate-800 overflow-x-auto text-xs font-mono text-sky-300 max-h-[500px]">
                {JSON.stringify(COMPONENT_DEFINITION_JSON_SCHEMA, null, 2)}
              </pre>
            </div>
          </div>
        )}
      </main>
    </div>
  );
};
