import React, { useState, useMemo, useRef, useEffect } from 'react';
import { 
  Search, ChevronDown, ChevronRight, ChevronLeft, Plus, Upload, Image as ImageIcon,
  Cpu, Radio, Zap, Grid, BatteryCharging, X, Check, Info, Code, FileText, Sparkles,
  Activity, Sliders
} from 'lucide-react';
import { cn } from '../../lib/utils';
import { ComponentDefinition, WorkspaceCategory, PlacedComponent, ComponentPin } from '../../types/circuitWorkspace';
import { COMPONENT_CATEGORIES, WORKSPACE_COMPONENTS } from './componentCatalog';
import { ComponentSvgRenderer } from './ComponentSvgRenderer';

// Pre-configured student quick-search suggestions
const QUICK_SEARCH_PILLS = [
  { label: 'Arduino', query: 'Arduino', icon: '⚡' },
  { label: 'LED', query: 'LED', icon: '💡' },
  { label: 'Sensor', query: 'Sensor', icon: '📡' },
  { label: 'Resistor', query: 'Resistor', icon: '🎛️' },
  { label: 'Servo', query: 'Servo', icon: '⚙️' },
  { label: 'Power', query: 'Power', icon: '🔋' },
];

/**
 * Highlights matching search substrings inside text
 */
function highlightMatch(text: string, query: string) {
  if (!query.trim()) return text;
  const q = query.trim();
  const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const parts = text.split(new RegExp(`(${escaped})`, 'gi'));
  return parts.map((part, i) => 
    part.toLowerCase() === q.toLowerCase() ? (
      <mark key={i} className="bg-sky-500/30 text-sky-200 px-0.5 rounded font-bold">
        {part}
      </mark>
    ) : (
      part
    )
  );
}

interface ComponentLibrarySidebarProps {
  onAddComponent: (def: ComponentDefinition, customImage?: string) => void;
  onCustomComponentCreated: (def: ComponentDefinition) => void;
  customComponents: ComponentDefinition[];
  onOpenAdminStudio?: () => void;
  onCollapse?: () => void;
}

export const ComponentLibrarySidebar: React.FC<ComponentLibrarySidebarProps> = ({
  onAddComponent,
  onCustomComponentCreated,
  customComponents,
  onOpenAdminStudio,
  onCollapse
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<WorkspaceCategory | 'all' | 'custom'>('all');
  const [collapsedCategories, setCollapsedCategories] = useState<Record<string, boolean>>({});
  const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);

  // Keyboard shortcut listener for quick search focus (Cmd+K, Ctrl+K, or '/')
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
      } else if (e.key === '/' && document.activeElement?.tagName !== 'INPUT' && document.activeElement?.tagName !== 'TEXTAREA') {
        e.preventDefault();
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Custom Upload Modal State
  const [customName, setCustomName] = useState('');
  const [customCategory, setCustomCategory] = useState<WorkspaceCategory>('sensors');
  const [customDescription, setCustomDescription] = useState('');
  const [customImagePreview, setCustomImagePreview] = useState<string | null>(null);
  const [customAssetPath, setCustomAssetPath] = useState('');
  const [customPinsCount, setCustomPinsCount] = useState(3);
  const [showCodeSnippet, setShowCodeSnippet] = useState(true);

  // Combined standard + custom components
  const allComponents = useMemo(() => {
    return [...WORKSPACE_COMPONENTS, ...customComponents];
  }, [customComponents]);

  // Real-time filtered components by search query, pins, category, and tags
  const filteredComponents = useMemo(() => {
    return allComponents.filter(comp => {
      const isCustomComp = comp.tags?.includes('admin-custom') || comp.defaultProperties?.customComponent || comp.id.startsWith('custom-') || comp.id.startsWith('admin-');
      const matchesCategory = 
        selectedCategory === 'all' ? true :
        selectedCategory === 'custom' ? isCustomComp :
        comp.category === selectedCategory;

      const q = searchQuery.toLowerCase().trim();
      if (!q) return matchesCategory;

      // Extract sensor control labels
      const sensorCtrl = comp.defaultProperties?.sensorControl || comp.defaultProperties?.behavior?.sensorControl;
      const sensorLabel = sensorCtrl?.label?.toLowerCase() || '';

      // Category semantic alias match (e.g. searching 'sensor' matches all sensors)
      const isCategoryMatch = 
        (q === 'sensor' || q === 'sensors') && comp.category === 'sensors' ||
        (q === 'mcu' || q === 'microcontroller' || q === 'microcontrollers') && comp.category === 'microcontrollers' ||
        (q === 'output' || q === 'actuator' || q === 'actuators') && comp.category === 'output' ||
        (q === 'basic') && comp.category === 'basic' ||
        (q === 'power' || q === 'battery') && comp.category === 'power';

      const matchesQuery = 
        isCategoryMatch ||
        comp.name.toLowerCase().includes(q) ||
        comp.description.toLowerCase().includes(q) ||
        comp.category.toLowerCase().includes(q) ||
        comp.tags?.some(t => t.toLowerCase().includes(q)) ||
        comp.pins?.some(p => p.name.toLowerCase().includes(q) || p.label?.toLowerCase().includes(q)) ||
        sensorLabel.includes(q);

      return matchesCategory && matchesQuery;
    });
  }, [allComponents, searchQuery, selectedCategory]);

  const toggleCategory = (catId: string) => {
    setCollapsedCategories(prev => ({
      ...prev,
      [catId]: !prev[catId]
    }));
  };

  const getCategoryIcon = (category: WorkspaceCategory) => {
    switch (category) {
      case 'microcontrollers': return <Cpu className="w-4 h-4 text-sky-400" />;
      case 'sensors': return <Radio className="w-4 h-4 text-emerald-400" />;
      case 'output': return <Zap className="w-4 h-4 text-amber-400" />;
      case 'basic': return <Grid className="w-4 h-4 text-purple-400" />;
      case 'power': return <BatteryCharging className="w-4 h-4 text-rose-400" />;
    }
  };

  const handleImageFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (event) => {
        const result = event.target?.result as string;
        setCustomImagePreview(result);
        setCustomAssetPath(file.name);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleCreateCustomComponent = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customName.trim()) return;

    // Generate standard default pins based on count
    const defaultPins: ComponentPin[] = Array.from({ length: customPinsCount }).map((_, i) => ({
      id: `pin-${i + 1}`,
      name: i === 0 ? 'VCC' : i === customPinsCount - 1 ? 'GND' : `SIG_${i}`,
      label: i === 0 ? 'VCC' : i === customPinsCount - 1 ? 'GND' : `P${i}`,
      type: i === 0 ? 'power' : i === customPinsCount - 1 ? 'gnd' : 'digital',
      x: 20 + i * (100 / Math.max(1, customPinsCount - 1)),
      y: 70,
      description: `Terminal ${i + 1}`
    }));

    const newDef: ComponentDefinition = {
      id: `custom-${Date.now()}`,
      name: customName.trim(),
      category: customCategory,
      description: customDescription.trim() || 'Custom user electronic component',
      width: 140,
      height: 90,
      tags: ['Custom', customCategory, customName],
      pins: defaultPins,
      defaultProperties: {
        custom: true,
        assetPath: customAssetPath || 'custom_asset.png',
        uploadedAt: new Date().toISOString()
      },
      previewImage: customImagePreview || undefined
    };

    onCustomComponentCreated(newDef);
    setIsUploadModalOpen(false);

    // Reset modal form
    setCustomName('');
    setCustomDescription('');
    setCustomImagePreview(null);
    setCustomAssetPath('');
  };

  return (
    <aside className="w-80 bg-slate-900/95 border-r border-slate-800 flex flex-col h-full select-none shrink-0 z-20">
      {/* Search & Filter Header */}
      <div className="p-3.5 border-b border-slate-800 space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
            Component Library
          </span>
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => {
                if (onOpenAdminStudio) onOpenAdminStudio();
                else setIsUploadModalOpen(true);
              }}
              className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold bg-gradient-to-r from-indigo-500/20 to-sky-500/20 hover:from-indigo-500/30 hover:to-sky-500/30 text-sky-300 border border-sky-500/30 transition-all hover:scale-105 active:scale-95 shadow-sm"
              title="Open Admin Component Creator & Pin Mapping Studio"
            >
              <Sparkles className="w-3.5 h-3.5 text-sky-400" />
              <span>Admin Studio</span>
            </button>
            {onCollapse && (
              <button
                onClick={onCollapse}
                className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 border border-slate-800 transition-colors"
                title="Hide Component Library (Press [)"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Search Bar with Shortcut & Clear Button */}
        <div className="space-y-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search Arduino, LED, Sensor, pin..."
              className="w-full bg-slate-950/80 border border-slate-800 rounded-lg pl-8 pr-14 py-1.5 text-xs text-slate-200 placeholder-slate-500 focus:outline-hidden focus:border-sky-500/80 focus:ring-2 focus:ring-sky-500/20 transition-all shadow-inner"
            />
            {searchQuery ? (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300 p-0.5 rounded transition-colors"
                title="Clear search query (Esc)"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            ) : (
              <span className="absolute right-2 top-1/2 -translate-y-1/2 text-[9px] font-mono text-slate-500 bg-slate-900 px-1.5 py-0.5 rounded border border-slate-800 pointer-events-none select-none">
                ⌘K
              </span>
            )}
          </div>

          {/* Quick Search Student Pills */}
          <div className="flex items-center gap-1 overflow-x-auto scrollbar-none pb-0.5">
            <span className="text-[10px] text-slate-500 font-medium shrink-0 mr-0.5">Quick:</span>
            {QUICK_SEARCH_PILLS.map(pill => {
              const isPillActive = searchQuery.toLowerCase().trim() === pill.query.toLowerCase().trim();
              return (
                <button
                  key={pill.label}
                  type="button"
                  onClick={() => {
                    if (isPillActive) {
                      setSearchQuery('');
                    } else {
                      setSearchQuery(pill.query);
                    }
                  }}
                  className={cn(
                    "px-2 py-0.5 rounded-full text-[10px] font-medium transition-all shrink-0 flex items-center gap-1 border",
                    isPillActive
                      ? "bg-sky-500/25 text-sky-200 border-sky-500/60 font-bold shadow-xs"
                      : "bg-slate-950/60 border-slate-800 text-slate-400 hover:text-slate-200 hover:border-slate-700"
                  )}
                  title={`Filter by ${pill.label}`}
                >
                  <span className="text-[10px]">{pill.icon}</span>
                  <span>{pill.label}</span>
                </button>
              );
            })}
          </div>

          {/* Category Quick Filter Chips */}
          <div className="flex items-center gap-1 overflow-x-auto pb-1 scrollbar-none text-[11px] pt-0.5">
            <button
              onClick={() => setSelectedCategory('all')}
              className={cn(
                "px-2.5 py-1 rounded-md font-medium whitespace-nowrap transition-colors",
                selectedCategory === 'all'
                  ? "bg-slate-800 text-sky-400 border border-slate-700 shadow-sm font-semibold"
                  : "text-slate-400 hover:text-slate-200 hover:bg-slate-800/50"
              )}
            >
              All ({allComponents.length})
            </button>
            <button
              onClick={() => setSelectedCategory('custom')}
              className={cn(
                "px-2.5 py-1 rounded-md font-medium whitespace-nowrap transition-colors flex items-center gap-1",
                selectedCategory === 'custom'
                  ? "bg-indigo-600 text-white shadow-sm font-bold"
                  : "text-indigo-400 hover:text-indigo-300 hover:bg-indigo-950/40"
              )}
            >
              <Sparkles className="w-3 h-3" />
              <span>Custom ({customComponents.length})</span>
            </button>
            {COMPONENT_CATEGORIES.map(cat => {
              const countInCat = allComponents.filter(c => c.category === cat.id).length;
              return (
                <button
                  key={cat.id}
                  onClick={() => setSelectedCategory(cat.id)}
                  className={cn(
                    "px-2.5 py-1 rounded-md font-medium whitespace-nowrap transition-colors",
                    selectedCategory === cat.id
                      ? "bg-slate-800 text-sky-400 border border-slate-700 shadow-sm font-semibold"
                      : "text-slate-400 hover:text-slate-200 hover:bg-slate-800/50"
                  )}
                >
                  {cat.name.split(' ')[0]} ({countInCat})
                </button>
              );
            })}
          </div>

          {/* Real-time Result Count and Filter Reset Bar */}
          <div className="flex items-center justify-between text-[11px] text-slate-400 px-0.5 pt-0.5">
            <span>
              {searchQuery || selectedCategory !== 'all' ? (
                <>
                  Found <span className="text-sky-400 font-bold">{filteredComponents.length}</span> of {allComponents.length} components
                </>
              ) : (
                <span>{allComponents.length} electronic modules ready</span>
              )}
            </span>
            {(searchQuery || selectedCategory !== 'all') && (
              <button
                onClick={() => { setSearchQuery(''); setSelectedCategory('all'); }}
                className="text-sky-400 hover:text-sky-300 font-medium hover:underline text-[10px]"
              >
                Reset filters
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Component Library List (Categorized Accordion) */}
      <div className="flex-1 overflow-y-auto p-3 space-y-4">
        {COMPONENT_CATEGORIES.map(category => {
          const compsInCat = filteredComponents.filter(c => c.category === category.id);
          if (selectedCategory !== 'all' && selectedCategory !== 'custom' && selectedCategory !== category.id) return null;
          if (compsInCat.length === 0 && searchQuery) return null;
          if (compsInCat.length === 0 && selectedCategory === 'custom') return null;

          // Auto-expand all categories when searching, otherwise respect user toggle
          const isCollapsed = searchQuery.trim() ? false : !!collapsedCategories[category.id];

          return (
            <div key={category.id} className="space-y-2">
              {/* Category Accordion Header */}
              <button
                onClick={() => toggleCategory(category.id)}
                className="w-full flex items-center justify-between py-1 text-left group"
              >
                <div className="flex items-center gap-2">
                  {getCategoryIcon(category.id)}
                  <span className="text-xs font-bold text-slate-200 group-hover:text-white">
                    {category.name}
                  </span>
                  <span className="text-[10px] text-slate-500 font-mono">
                    ({compsInCat.length})
                  </span>
                </div>
                {isCollapsed ? (
                  <ChevronRight className="w-3.5 h-3.5 text-slate-500 group-hover:text-slate-300" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5 text-slate-500 group-hover:text-slate-300" />
                )}
              </button>

              {/* Category Items Grid */}
              {!isCollapsed && (
                <div className="grid grid-cols-1 gap-2.5">
                  {compsInCat.map(comp => {
                    const isCustom = comp.tags?.includes('admin-custom') || comp.defaultProperties?.customComponent || comp.id.startsWith('custom-') || comp.id.startsWith('admin-');
                    const protocols: string[] = comp.defaultProperties?.protocols || comp.defaultProperties?.behavior?.protocols || [];
                    const sensorCtrl = comp.defaultProperties?.sensorControl || comp.defaultProperties?.behavior?.sensorControl;

                    return (
                      <div
                        key={comp.id}
                        draggable
                        onDragStart={(e) => {
                          e.dataTransfer.setData('application/json', JSON.stringify({ defId: comp.id, name: comp.name }));
                          e.dataTransfer.effectAllowed = 'copy';
                        }}
                        className="group bg-slate-950/70 hover:bg-slate-800/80 border border-slate-800/90 hover:border-sky-500/50 rounded-xl p-2.5 flex items-center gap-3 transition-all shadow-sm hover:shadow-sky-500/5 cursor-grab active:cursor-grabbing"
                      >
                        {/* Component Clean Preview Image / SVG */}
                        <div className="w-16 h-14 bg-slate-900 rounded-lg border border-slate-800 flex items-center justify-center p-1 overflow-hidden shrink-0 group-hover:border-slate-700 transition-colors">
                          {comp.previewImage ? (
                            <img src={comp.previewImage} alt={comp.name} className="max-w-full max-h-full object-contain" />
                          ) : (
                            <div className="scale-50 origin-center pointer-events-none">
                              <ComponentSvgRenderer
                                component={{
                                  id: 'preview',
                                  defId: comp.id,
                                  name: comp.name,
                                  category: comp.category,
                                  x: 0,
                                  y: 0,
                                  rotation: 0,
                                  properties: comp.defaultProperties
                                }}
                                definition={comp}
                              />
                            </div>
                          )}
                        </div>

                        {/* Info & Add Button */}
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between gap-1">
                            <h4 className="text-xs font-semibold text-slate-200 group-hover:text-sky-300 truncate">
                              {highlightMatch(comp.name, searchQuery)}
                            </h4>
                            <span className="text-[10px] text-slate-500 font-mono shrink-0">
                              {comp.pins.length} pins
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-400 line-clamp-1 mt-0.5">
                            {comp.description}
                          </p>
                          <div className="flex items-center justify-between mt-1.5">
                            <div className="flex items-center gap-1 truncate max-w-[140px]">
                              {isCustom ? (
                                <span className="text-[9px] px-1.5 py-0.2 rounded bg-indigo-950 text-indigo-400 border border-indigo-800 font-bold uppercase tracking-wider">
                                  Custom
                                </span>
                              ) : (
                                <span className="text-[9px] uppercase font-bold text-slate-500 tracking-wider">
                                  {comp.category}
                                </span>
                              )}
                              {sensorCtrl?.enabled && (
                                <span className="text-[8.5px] px-1 py-0.2 rounded bg-emerald-950 text-emerald-300 border border-emerald-800 font-semibold flex items-center gap-0.5" title="Has interactive simulation controls">
                                  <Sliders className="w-2.5 h-2.5 text-emerald-400" />
                                  <span>Sensor</span>
                                </span>
                              )}
                              {protocols.slice(0, 1).map(pr => pr !== 'None/Standard' && (
                                <span key={pr} className="text-[8.5px] px-1 py-0.2 rounded bg-purple-950 text-purple-300 border border-purple-800 font-mono">
                                  {pr}
                                </span>
                              ))}
                            </div>
                            <button
                              onClick={() => onAddComponent(comp, comp.previewImage)}
                              className="flex items-center gap-1 text-[10px] font-semibold text-sky-400 hover:text-sky-300 bg-sky-500/10 hover:bg-sky-500/20 px-2 py-0.5 rounded transition-colors"
                              title="Add to canvas"
                            >
                              <Plus className="w-3 h-3" />
                              <span>Add</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}

        {/* Enhanced Educational Student Empty State */}
        {filteredComponents.length === 0 && (
          <div className="text-center py-10 px-4 text-slate-500 space-y-3 bg-slate-950/40 rounded-xl border border-slate-800/60 mx-1">
            <div className="w-10 h-10 mx-auto rounded-full bg-slate-900 border border-slate-800 flex items-center justify-center text-slate-400">
              <Search className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs font-semibold text-slate-200">
                No components match "{searchQuery}"
              </p>
              <p className="text-[11px] text-slate-500 mt-1">
                Try searching for general keywords or click below:
              </p>
            </div>
            <div className="flex flex-wrap justify-center gap-1.5 pt-1">
              {['Arduino', 'LED', 'Sensor', 'Resistor', 'Servo', 'Power'].map(preset => (
                <button
                  key={preset}
                  onClick={() => setSearchQuery(preset)}
                  className="text-[10px] px-2 py-1 rounded-md bg-slate-900 hover:bg-slate-800 text-sky-400 border border-slate-800 transition-colors flex items-center gap-1 font-medium"
                >
                  <Search className="w-2.5 h-2.5" />
                  <span>{preset}</span>
                </button>
              ))}
            </div>
            <div className="pt-2">
              <button
                onClick={() => { setSearchQuery(''); setSelectedCategory('all'); }}
                className="text-xs text-sky-400 hover:text-sky-300 font-semibold underline"
              >
                Reset all filters
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Upload Custom Component / Image Modal */}
      {isUploadModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-xl max-h-[90vh] overflow-y-auto p-6 space-y-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-lg bg-sky-500/20 text-sky-400">
                  <Upload className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-white">Add Custom Component</h3>
                  <p className="text-xs text-slate-400">Upload a custom PNG/SVG or bind an asset path to component state</p>
                </div>
              </div>
              <button
                onClick={() => setIsUploadModalOpen(false)}
                className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateCustomComponent} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Component Name *</label>
                  <input
                    type="text"
                    required
                    value={customName}
                    onChange={(e) => setCustomName(e.target.value)}
                    placeholder="e.g. NeoPixel RGB Ring"
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-sky-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Category</label>
                  <select
                    value={customCategory}
                    onChange={(e) => setCustomCategory(e.target.value as WorkspaceCategory)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-sky-500"
                  >
                    {COMPONENT_CATEGORIES.map(c => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Description</label>
                <input
                  type="text"
                  value={customDescription}
                  onChange={(e) => setCustomDescription(e.target.value)}
                  placeholder="e.g. 16-LED addressable circular WS2812B display"
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-sky-500"
                />
              </div>

              {/* Image Upload Area */}
              <div className="space-y-2">
                <label className="block text-xs font-semibold text-slate-300">
                  Custom PNG / SVG Image
                </label>
                <div className="border-2 border-dashed border-slate-700 hover:border-sky-500/60 rounded-xl p-4 text-center transition-colors bg-slate-950/50">
                  {customImagePreview ? (
                    <div className="space-y-3">
                      <div className="w-24 h-24 mx-auto bg-slate-900 rounded-lg p-2 border border-slate-700 flex items-center justify-center">
                        <img src={customImagePreview} alt="Preview" className="max-w-full max-h-full object-contain" />
                      </div>
                      <div className="flex items-center justify-center gap-2">
                        <span className="text-xs text-emerald-400 flex items-center gap-1 font-medium">
                          <Check className="w-3.5 h-3.5" /> Image Loaded ({customAssetPath || 'base64'})
                        </span>
                        <button
                          type="button"
                          onClick={() => { setCustomImagePreview(null); setCustomAssetPath(''); }}
                          className="text-xs text-red-400 hover:underline"
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  ) : (
                    <label className="cursor-pointer block space-y-2">
                      <ImageIcon className="w-8 h-8 mx-auto text-slate-500" />
                      <div>
                        <span className="text-xs font-semibold text-sky-400 hover:underline">Click to upload file</span>
                        <span className="text-xs text-slate-400"> or drag and drop</span>
                      </div>
                      <p className="text-[10px] text-slate-500">Supports PNG, SVG, JPG, WebP</p>
                      <input
                        type="file"
                        accept="image/png,image/svg+xml,image/jpeg,image/webp"
                        onChange={handleImageFileChange}
                        className="hidden"
                      />
                    </label>
                  )}
                </div>
              </div>

              {/* Number of connection pins */}
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Pins / Terminals Count: {customPinsCount}
                </label>
                <input
                  type="range"
                  min="2"
                  max="8"
                  value={customPinsCount}
                  onChange={(e) => setCustomPinsCount(parseInt(e.target.value))}
                  className="w-full accent-sky-500 cursor-pointer"
                />
                <div className="flex justify-between text-[10px] text-slate-500">
                  <span>2 pins (Basic)</span>
                  <span>4 pins (Sensor)</span>
                  <span>8 pins (Module)</span>
                </div>
              </div>

              {/* Educational Code Logic Explainer */}
              <div className="bg-slate-950 rounded-xl p-3 border border-slate-800 space-y-2">
                <button
                  type="button"
                  onClick={() => setShowCodeSnippet(!showCodeSnippet)}
                  className="w-full flex items-center justify-between text-xs font-semibold text-slate-300"
                >
                  <span className="flex items-center gap-1.5 text-sky-400">
                    <Code className="w-3.5 h-3.5" />
                    How Asset Path Binds to Component Object State
                  </span>
                  <span className="text-[10px] text-slate-500">
                    {showCodeSnippet ? 'Hide Code' : 'Show Code'}
                  </span>
                </button>

                {showCodeSnippet && (
                  <pre className="text-[10px] font-mono text-slate-300 bg-slate-900 p-2.5 rounded-lg overflow-x-auto leading-relaxed border border-slate-800/80">
{`// Component State Definition
interface PlacedComponent {
  id: string;             // Unique placement instance
  defId: string;          // Catalog definition
  name: string;           // Display title
  customImageUrl?: string;// Data URI (data:image/...) or local /assets path
  category: WorkspaceCategory;
  pins: ComponentPin[];   // Live interactive wire anchor points
  properties: Record<string, any>;
}

// Handler binding uploaded asset:
const newComponent: PlacedComponent = {
  id: "custom-" + Date.now(),
  defId: "custom-${customName.toLowerCase().replace(/\\s+/g, '-') || 'component'}",
  name: "${customName || 'Custom Sensor'}",
  customImageUrl: imageBase64String, // Bound to state!
  category: "${customCategory}",
  x: 250, y: 150,
  pins: defaultPins
};`}
                  </pre>
                )}
              </div>

              {/* Form Buttons */}
              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsUploadModalOpen(false)}
                  className="px-4 py-2 rounded-lg text-xs font-semibold text-slate-300 hover:bg-slate-800 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg text-xs font-semibold bg-sky-500 hover:bg-sky-400 text-white shadow-md shadow-sky-500/20 transition-all"
                >
                  Create & Add to Library
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </aside>
  );
};
