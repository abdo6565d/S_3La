import React, { useState, useMemo, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  X,
  Search,
  Sparkles,
  Clock,
  Rocket,
  Zap,
  Check,
  ChevronDown,
  ChevronUp,
  Layers,
  ArrowRight,
  AlertTriangle,
  Copy,
  Info,
  Sliders,
  CheckCircle2,
  Tag,
  Radio,
  Bell,
  Sun,
  Thermometer,
  RotateCcw,
  CircleDot,
  Wind,
  Droplets,
  Sprout,
  Compass,
  Cpu,
  Grid
} from 'lucide-react';
import { cn } from '../lib/utils';
import {
  StarterTemplate,
  STARTER_TEMPLATES,
  TEMPLATE_CATEGORIES,
  TemplateCategory,
  TemplateDifficulty
} from '../templates/starterTemplates';
import { POPULAR_COMPONENTS } from '../constants';

interface StarterTemplatesModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectTemplate: (template: StarterTemplate) => void;
  currentComponentsCount: number;
}

// Map component IDs to icons for visual badges
const COMPONENT_ICON_MAP: Record<string, React.ElementType> = {
  uno: Cpu,
  led: Zap,
  resistor: Layers,
  'resistor-330': Layers,
  breadboard: Grid,
  ultrasonic: Radio,
  buzzer: Bell,
  ldr: Sun,
  ds18b20: Thermometer,
  dht11: Thermometer,
  'pir-sensor': EyeIcon,
  'push-button': CircleDot,
  'soil-moisture': Sprout,
  relay: Zap,
  'pump-motor': Droplets,
  'servo-motor': RotateCcw,
  'gas-sensor': Wind,
  joystick: Compass,
  mpu6050: Compass
};

function EyeIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg 
      viewBox="0 0 24 24" 
      width="24" 
      height="24" 
      stroke="currentColor" 
      strokeWidth="2" 
      fill="none" 
      strokeLinecap="round" 
      strokeLinejoin="round" 
      {...props}
    >
      <path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

export const StarterTemplatesModal: React.FC<StarterTemplatesModalProps> = ({
  isOpen,
  onClose,
  onSelectTemplate,
  currentComponentsCount
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<TemplateCategory>('All');
  const [selectedDifficulty, setSelectedDifficulty] = useState<'All' | TemplateDifficulty>('All');
  const [previewTemplateId, setPreviewTemplateId] = useState<string | null>(null);
  const [pendingConfirmTemplate, setPendingConfirmTemplate] = useState<StarterTemplate | null>(null);
  const [copiedCodeId, setCopiedCodeId] = useState<string | null>(null);

  // Close on Escape key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (pendingConfirmTemplate) {
          setPendingConfirmTemplate(null);
        } else {
          onClose();
        }
      }
    };
    if (isOpen) {
      window.addEventListener('keydown', handleKeyDown);
    }
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, pendingConfirmTemplate, onClose]);

  // Filter templates
  const filteredTemplates = useMemo(() => {
    return STARTER_TEMPLATES.filter(tpl => {
      // Category match
      if (selectedCategory !== 'All' && tpl.category !== selectedCategory) {
        return false;
      }
      // Difficulty match
      if (selectedDifficulty !== 'All' && tpl.difficulty !== selectedDifficulty) {
        return false;
      }
      // Search query match
      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase().trim();
        const matchesName = tpl.name.toLowerCase().includes(query);
        const matchesSummary = tpl.summary.toLowerCase().includes(query);
        const matchesDesc = tpl.description.toLowerCase().includes(query);
        const matchesTags = tpl.tags.some(tag => tag.toLowerCase().includes(query));
        const matchesComponents = tpl.selectedComponentIds.some(id => id.toLowerCase().includes(query));
        return matchesName || matchesSummary || matchesDesc || matchesTags || matchesComponents;
      }
      return true;
    });
  }, [searchQuery, selectedCategory, selectedDifficulty]);

  // Compute category counts
  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = { All: STARTER_TEMPLATES.length };
    STARTER_TEMPLATES.forEach(tpl => {
      counts[tpl.category] = (counts[tpl.category] || 0) + 1;
    });
    return counts;
  }, []);

  const handleTriggerLoad = (template: StarterTemplate) => {
    if (currentComponentsCount > 0) {
      // Prompt confirmation
      setPendingConfirmTemplate(template);
    } else {
      // Load directly
      onSelectTemplate(template);
      onClose();
    }
  };

  const handleConfirmLoad = () => {
    if (pendingConfirmTemplate) {
      onSelectTemplate(pendingConfirmTemplate);
      setPendingConfirmTemplate(null);
      onClose();
    }
  };

  const handleCopyCode = (template: StarterTemplate) => {
    const previewCode = `// Starter Template: ${template.name}
// Hardware: ${template.selectedComponentIds.join(', ')}
${template.circuitOverview.logicSummary}
// Intent: ${template.intent}`;
    navigator.clipboard.writeText(previewCode);
    setCopiedCodeId(template.id);
    setTimeout(() => setCopiedCodeId(null), 2000);
  };

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <div role="dialog" aria-modal="true" aria-label="Starter templates" className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-black/80 backdrop-blur-md animate-fade-in overflow-hidden">
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 15 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 15 }}
          transition={{ duration: 0.2 }}
          className="bg-lab-card border border-lab-accent/40 rounded-2xl w-full max-w-5xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh] relative"
        >
          {/* Header */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between p-5 border-b border-lab-border bg-black/50 gap-4 shrink-0">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-lab-accent/20 border border-lab-accent/40 flex items-center justify-center text-lab-accent shrink-0 shadow-lg shadow-lab-accent/10">
                <Sparkles className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-lg font-bold text-white tracking-tight">Starter Templates Library</h2>
                  <span className="text-[10px] bg-lab-accent/20 text-lab-accent border border-lab-accent/30 font-bold px-2 py-0.5 rounded-full font-mono">
                    {STARTER_TEMPLATES.length} Ready Projects
                  </span>
                </div>
                <p className="text-xs text-lab-muted">
                  Choose a pre-built project to immediately load components, schematic connections, and Arduino code.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 self-end sm:self-center">
              <button aria-label="Close modal (Esc)"
                type="button"
                onClick={onClose}
                className="text-lab-muted hover:text-white p-2 rounded-xl hover:bg-white/10 transition-colors"
                title="Close modal (Esc)"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Search & Category Filter Bar */}
          <div className="p-4 sm:p-5 border-b border-lab-border bg-black/30 space-y-3 shrink-0">
            <div className="flex flex-col sm:flex-row items-center gap-3">
              {/* Search Input */}
              <div className="relative w-full sm:flex-1">
                <Search className="w-4 h-4 text-lab-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input aria-label="Search templates by name, component (e.g. 'ultrasonic', 'LED'), or keyword..."
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search templates by name, component (e.g. 'ultrasonic', 'LED'), or keyword..."
                  className="w-full bg-black/40 border border-lab-border rounded-xl pl-10 pr-9 py-2 text-xs text-white placeholder-lab-muted focus:outline-none focus:ring-2 focus:ring-lab-accent transition-all"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-lab-muted hover:text-white"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {/* Difficulty Dropdown / Filter */}
              <div className="flex items-center gap-1.5 shrink-0 w-full sm:w-auto justify-end">
                <span className="text-[11px] font-bold text-lab-muted uppercase tracking-wider hidden sm:inline">
                  Level:
                </span>
                <div className="flex bg-black/50 border border-lab-border rounded-xl p-1 gap-1 w-full sm:w-auto">
                  {(['All', 'Beginner', 'Intermediate', 'Advanced'] as const).map(diff => (
                    <button
                      key={diff}
                      type="button"
                      onClick={() => setSelectedDifficulty(diff)}
                      className={cn(
                        "px-2.5 py-1 text-[11px] font-bold rounded-lg transition-all flex-1 sm:flex-initial text-center",
                        selectedDifficulty === diff
                          ? diff === 'Beginner'
                            ? "bg-green-500/20 text-green-300 border border-green-500/40"
                            : diff === 'Intermediate'
                              ? "bg-amber-500/20 text-amber-300 border border-amber-500/40"
                              : diff === 'Advanced'
                                ? "bg-purple-500/20 text-purple-300 border border-purple-500/40"
                                : "bg-lab-accent/20 text-lab-accent border border-lab-accent/40"
                          : "text-lab-muted hover:text-white"
                      )}
                    >
                      {diff}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Category Pills Strip */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar text-xs">
              {TEMPLATE_CATEGORIES.map(cat => {
                const isSelected = selectedCategory === cat;
                const count = categoryCounts[cat] || 0;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSelectedCategory(cat)}
                    className={cn(
                      "px-3 py-1.5 rounded-xl font-bold whitespace-nowrap transition-all flex items-center gap-1.5 shrink-0 text-[11px]",
                      isSelected
                        ? "bg-lab-accent text-white shadow-md shadow-lab-accent/20 border border-lab-accent"
                        : "bg-black/30 border border-lab-border text-lab-muted hover:border-lab-muted hover:text-white"
                    )}
                  >
                    <span>{cat}</span>
                    <span className={cn(
                      "px-1.5 py-0.2 rounded-full text-[9px] font-mono",
                      isSelected ? "bg-black/30 text-white" : "bg-white/10 text-lab-muted"
                    )}>
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Templates Grid Body */}
          <div className="p-4 sm:p-6 overflow-y-auto flex-1 space-y-4">
            {filteredTemplates.length === 0 ? (
              <div className="bg-black/20 border border-dashed border-lab-border rounded-2xl p-12 text-center space-y-3">
                <div className="w-12 h-12 rounded-xl bg-lab-muted/10 border border-lab-border flex items-center justify-center text-lab-muted mx-auto">
                  <Search className="w-6 h-6" />
                </div>
                <h3 className="text-sm font-bold text-white">No starter templates match your criteria</h3>
                <p className="text-xs text-lab-muted max-w-sm mx-auto">
                  Try clearing your search query or selecting "All" categories to view the full library.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setSelectedCategory('All');
                    setSelectedDifficulty('All');
                  }}
                  className="px-3.5 py-1.5 bg-lab-accent/20 text-lab-accent border border-lab-accent/40 rounded-xl text-xs font-bold hover:bg-lab-accent/30 transition-all"
                >
                  Reset Filters
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {filteredTemplates.map(template => {
                  const isPreviewing = previewTemplateId === template.id;
                  const difficultyColor = 
                    template.difficulty === 'Beginner' 
                      ? 'bg-green-500/15 text-green-400 border-green-500/30'
                      : template.difficulty === 'Intermediate'
                        ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                        : 'bg-purple-500/15 text-purple-300 border-purple-500/30';

                  return (
                    <div
                      key={template.id}
                      className={cn(
                        "bg-lab-card/95 border rounded-2xl p-5 flex flex-col justify-between transition-all relative group",
                        isPreviewing 
                          ? "border-lab-accent shadow-xl shadow-lab-accent/10 ring-1 ring-lab-accent/30" 
                          : "border-lab-border hover:border-lab-muted/80 hover:bg-white/[0.02]"
                      )}
                    >
                      {/* Top Badges: Category & Difficulty */}
                      <div>
                        <div className="flex items-center justify-between gap-2 mb-2.5">
                          <span className="text-[10px] uppercase font-bold tracking-wider text-lab-muted bg-black/40 px-2 py-0.5 rounded-md border border-white/5">
                            {template.category}
                          </span>
                          <div className="flex items-center gap-1.5">
                            <span className={cn(
                              "text-[10px] font-bold px-2 py-0.5 rounded-md border",
                              difficultyColor
                            )}>
                              {template.difficulty}
                            </span>
                            <span className="text-[10px] font-medium text-lab-muted flex items-center gap-1 bg-black/40 px-2 py-0.5 rounded-md border border-white/5">
                              <Clock className="w-3 h-3 text-lab-muted" />
                              {template.estimatedTime}
                            </span>
                          </div>
                        </div>

                        {/* Title & Summary */}
                        <h3 className="text-base font-bold text-white group-hover:text-lab-accent transition-colors flex items-center gap-2">
                          <span>{template.name}</span>
                        </h3>
                        <p className="text-xs text-lab-muted mt-1 leading-relaxed line-clamp-2">
                          {template.summary}
                        </p>

                        {/* Component Badges Strip */}
                        <div className="mt-3.5 pt-3 border-t border-lab-border/60">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-lab-muted block mb-2">
                            Circuit Components Included:
                          </span>
                          <div className="flex flex-wrap gap-1.5">
                            {template.selectedComponentIds.map(compId => {
                              const meta = POPULAR_COMPONENTS.find(c => c.id === compId);
                              const Icon = COMPONENT_ICON_MAP[compId] || Zap;
                              const count = compId === 'led' 
                                ? template.componentCounts['led'] || 1 
                                : compId === 'resistor' 
                                  ? template.resistors.length 
                                  : (template.componentCounts[compId] || 1);

                              return (
                                <div
                                  key={compId}
                                  className="flex items-center gap-1.5 px-2 py-1 rounded-lg bg-black/50 border border-lab-border/80 text-[11px] text-lab-text"
                                  title={meta?.description || compId}
                                >
                                  <Icon className="w-3 h-3 text-lab-accent shrink-0" />
                                  <span className="font-semibold">{meta?.name || compId}</span>
                                  {count > 1 && (
                                    <span className="text-[9px] font-mono font-bold text-lab-accent bg-lab-accent/10 px-1 rounded">
                                      {count}x
                                    </span>
                                  )}
                                  {compId === 'led' && template.ledColors.length > 0 && (
                                    <span className="flex items-center gap-0.5 ml-0.5">
                                      {template.ledColors.slice(0, 3).map((col, cIdx) => (
                                        <span 
                                          key={cIdx} 
                                          className="w-1.5 h-1.5 rounded-full inline-block"
                                          style={{ 
                                            backgroundColor: col.toLowerCase() === 'green' 
                                              ? '#22c55e' 
                                              : col.toLowerCase() === 'blue' 
                                                ? '#3b82f6' 
                                                : col.toLowerCase() === 'yellow' 
                                                  ? '#eab308' 
                                                  : col.toLowerCase() === 'orange'
                                                    ? '#f97316'
                                                    : '#ef4444' 
                                          }} 
                                        />
                                      ))}
                                    </span>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        </div>

                        {/* Learning Objectives Preview Button / Drawer */}
                        {isPreviewing && (
                          <motion.div
                            initial={{ opacity: 0, height: 0 }}
                            animate={{ opacity: 1, height: 'auto' }}
                            exit={{ opacity: 0, height: 0 }}
                            className="mt-4 pt-3 border-t border-lab-accent/20 space-y-3 bg-black/40 p-3.5 rounded-xl border"
                          >
                            <div>
                              <span className="text-[10px] font-bold uppercase tracking-wider text-lab-accent block mb-1 flex items-center gap-1">
                                <Info className="w-3 h-3" />
                                Educational Overview & Goals
                              </span>
                              <p className="text-xs text-lab-text leading-relaxed">
                                {template.description}
                              </p>
                            </div>

                            {/* Learning Highlights */}
                            <div className="space-y-1">
                              <span className="text-[10px] font-bold uppercase tracking-wider text-lab-muted block">
                                Key Concepts Mastered:
                              </span>
                              <ul className="space-y-1">
                                {template.learningObjectives.map((obj, oIdx) => (
                                  <li key={oIdx} className="text-[11px] text-lab-muted flex items-start gap-1.5">
                                    <CheckCircle2 className="w-3 h-3 text-green-400 shrink-0 mt-0.5" />
                                    <span>{obj}</span>
                                  </li>
                                ))}
                              </ul>
                            </div>

                            {/* Pin Assignment Overview */}
                            <div>
                              <span className="text-[10px] font-bold uppercase tracking-wider text-lab-muted block mb-1">
                                Hardware Pin Mapping:
                              </span>
                              <div className="bg-black/60 rounded-lg p-2 font-mono text-[10px] space-y-1 border border-white/5">
                                {template.circuitOverview.pinAssignments.map((pa, pIdx) => (
                                  <div key={pIdx} className="flex items-center justify-between text-lab-text">
                                    <span className="text-amber-400 font-bold">{pa.pin}</span>
                                    <span className="text-lab-muted truncate mx-2">{pa.component}</span>
                                    <span className="text-cyan-300 text-right truncate text-[9px]">{pa.role}</span>
                                  </div>
                                ))}
                              </div>
                            </div>
                          </motion.div>
                        )}
                      </div>

                      {/* Card Footer Actions */}
                      <div className="mt-4 pt-3 border-t border-lab-border/60 flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => setPreviewTemplateId(isPreviewing ? null : template.id)}
                          className="px-2.5 py-1.5 bg-black/40 hover:bg-white/5 text-lab-muted hover:text-white border border-lab-border rounded-xl text-[11px] font-bold flex items-center gap-1.5 transition-colors"
                        >
                          {isPreviewing ? (
                            <>
                              <ChevronUp className="w-3.5 h-3.5" />
                              <span>Hide Details</span>
                            </>
                          ) : (
                            <>
                              <ChevronDown className="w-3.5 h-3.5" />
                              <span>Preview Details</span>
                            </>
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => handleTriggerLoad(template)}
                          className="px-3.5 py-1.5 bg-lab-accent hover:bg-orange-600 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all shadow-md shadow-lab-accent/20 hover:scale-[1.02] active:scale-[0.98]"
                        >
                          <Rocket className="w-3.5 h-3.5" />
                          <span>Load Template</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Confirmation Overlay if replacing current workspace */}
          <AnimatePresence>
            {pendingConfirmTemplate && (
              <div className="absolute inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-4 animate-fade-in">
                <motion.div
                  initial={{ opacity: 0, scale: 0.95 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.95 }}
                  className="bg-lab-card border border-lab-accent/60 rounded-2xl p-6 max-w-md w-full space-y-4 shadow-2xl text-center"
                >
                  <div className="w-12 h-12 rounded-2xl bg-amber-500/15 border border-amber-500/40 text-amber-400 flex items-center justify-center mx-auto shadow-lg shadow-amber-500/10">
                    <AlertTriangle className="w-6 h-6" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-white">Load Starter Template?</h3>
                    <p className="text-xs text-lab-muted mt-1 leading-relaxed">
                      You currently have <strong className="text-white">{currentComponentsCount} component{currentComponentsCount === 1 ? '' : 's'}</strong> in your Custom Builder workspace. Loading <strong className="text-lab-accent">{pendingConfirmTemplate.name}</strong> will replace them with the pre-built circuit and generate its Arduino code.
                    </p>
                  </div>

                  <div className="flex items-center gap-3 pt-2">
                    <button
                      type="button"
                      onClick={() => setPendingConfirmTemplate(null)}
                      className="flex-1 py-2.5 bg-black/40 hover:bg-white/10 text-lab-text rounded-xl text-xs font-bold border border-lab-border transition-colors"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={handleConfirmLoad}
                      className="flex-1 py-2.5 bg-lab-accent hover:bg-orange-600 text-white rounded-xl text-xs font-bold transition-all shadow-lg shadow-lab-accent/30 flex items-center justify-center gap-1.5"
                    >
                      <Rocket className="w-3.5 h-3.5" />
                      <span>Yes, Load Template</span>
                    </button>
                  </div>
                </motion.div>
              </div>
            )}
          </AnimatePresence>

          {/* Footer Bar */}
          <div className="p-4 border-t border-lab-border bg-black/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0 text-xs text-lab-muted">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-lab-accent shrink-0" />
              <span>
                Templates include breadboard wiring, pin connections, hardware limits, and real-time simulator code.
              </span>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-1.5 bg-black/40 hover:bg-white/10 text-lab-text rounded-xl font-bold border border-lab-border self-end sm:self-auto transition-colors"
            >
              Close
            </button>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
