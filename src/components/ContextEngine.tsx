import React, { useState, useEffect } from 'react';
import { Search, Globe, Lightbulb, Loader2, AlertCircle, Zap, Atom, Sparkles, Briefcase, HelpCircle } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { SavedProject, POPULAR_COMPONENTS } from '../constants';
import { generateContextLocal } from '../lib/selfProcessingEngine';
import { cn } from '../lib/utils';

interface ContextEngineProps {
  currentProject?: SavedProject | null;
}

const QUICK_TOPICS = [
  'HC-SR04 Speed of Sound & Echolocation',
  'DS18B20 Semiconductor Bandgap & Thermal Physics',
  'Pulse-Width Modulation (PWM) & Motor Torque',
  'Photoresistor Light-Dependent Carrier Generation',
  'I2C Two-Wire Serial Bus Architecture',
  'PID Closed-Loop Control Systems'
];

export default function ContextEngine({ currentProject }: ContextEngineProps) {
  const [topic, setTopic] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Assist Mode state: AI Assistant (Gemini) vs Self-Processing
  const [assistMode, setAssistMode] = useState<'ai' | 'self-processing'>(() => {
    const saved = localStorage.getItem('steam_assist_mode');
    return (saved === 'ai' || saved === 'self-processing') ? saved : 'ai';
  });

  useEffect(() => {
    localStorage.setItem('steam_assist_mode', assistMode);
  }, [assistMode]);

  const [result, setResult] = useState<{
    analogy: string;
    application: string;
    science: string;
    careerLink?: string;
    discussionQuestions?: string[];
  } | null>(() => {
    return generateContextLocal('', currentProject);
  });

  // Pre-fill topic if current project changes
  useEffect(() => {
    if (currentProject) {
      const components = currentProject.selectedComponentIds
        .map(id => {
          if (id === 'resistor' || id === 'resistor-330') {
            if (currentProject.resistors && currentProject.resistors.length > 0) {
              return `${currentProject.resistors.length} Resistors (${currentProject.resistors.map(r => `${r.id}: ${r.value}`).join(', ')})`;
            }
            if (currentProject.resistorValue) {
              return `${currentProject.resistorValue} Resistor`;
            }
          }
          const found = POPULAR_COMPONENTS.find(c => c.id === id || (id === 'resistor-330' && c.id === 'resistor'));
          return found?.name || id;
        })
        .join(' and ');
      const newTopic = `${components} for ${currentProject.intent}`;
      setTopic(newTopic);
      setResult(generateContextLocal(newTopic, currentProject));
    }
  }, [currentProject]);

  const generateContext = async (e?: React.FormEvent, customTopic?: string) => {
    if (e) e.preventDefault();
    const query = (typeof customTopic === 'string' ? customTopic : topic).trim();
    if (!query) return;

    setLoading(true);
    setError(null);
    try {
      if (assistMode === 'ai') {
        const response = await fetch('/api/ai/generate-context', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            topic: query,
            currentProject
          })
        });

        const resData = await response.json();
        if (!response.ok || !resData.success) {
          throw new Error(resData.error || "Failed to generate AI context.");
        }
        setResult(resData.data);
      } else {
        await new Promise(r => setTimeout(r, 80)); // Fast feedback pulse
        const localData = generateContextLocal(query, currentProject);
        setResult(localData);
      }
    } catch (err: any) {
      console.error("Context synthesis failed:", err);
      // Fallback to local data
      const localData = generateContextLocal(query, currentProject);
      setResult(localData);
      setError(err?.message ? `Note: Showing local knowledge base (${err.message})` : null);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold flex items-center gap-2">
            <Globe className="text-lab-accent w-5 h-5" />
            Context Engine
          </h2>
          <p className="text-sm text-lab-muted">Bridge STEAM topics to real-world industrial and biological analogies</p>
        </div>

        {/* Assist Mode Toggle */}
        <div className="flex items-center bg-black/60 p-1 rounded-xl border border-lab-border shadow-sm self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setAssistMode('ai')}
            className={cn(
              "flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all",
              assistMode === 'ai'
                ? "bg-purple-600/30 text-purple-200 border border-purple-500/50 shadow-sm shadow-purple-500/20"
                : "text-lab-muted hover:text-white"
            )}
          >
            <Sparkles className="w-3.5 h-3.5 text-purple-400" />
            <span>AI Assistant</span>
            <span className="text-[9px] bg-purple-500/30 text-purple-300 px-1 py-0.2 rounded font-mono">Gemini</span>
          </button>
          <button
            type="button"
            onClick={() => setAssistMode('self-processing')}
            className={cn(
              "flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all",
              assistMode === 'self-processing'
                ? "bg-amber-500/20 text-amber-300 border border-amber-500/40 shadow-sm shadow-amber-500/10"
                : "text-lab-muted hover:text-white"
            )}
          >
            <Zap className="w-3.5 h-3.5 text-amber-400" />
            <span>Self-Processing</span>
            <span className="text-[9px] bg-amber-500/20 text-amber-300 px-1 py-0.2 rounded font-mono">Local</span>
          </button>
        </div>
      </div>

      <form onSubmit={(e) => generateContext(e)} className="relative">
        <input aria-label={
            assistMode === 'ai'
              ? "Prompt AI on any STEAM topic, sensor, or real-world application (e.g., How does ultrasonic echolocation work in submarines?)..."
              : "Enter a STEAM topic (e.g., PID Control, Photosynthesis, Ultrasonic Sensors)..."
          }
          type="text"
          value={topic}
          onChange={(e) => setTopic(e.target.value)}
          placeholder={
            assistMode === 'ai'
              ? "Prompt AI on any STEAM topic, sensor, or real-world application (e.g., How does ultrasonic echolocation work in submarines?)..."
              : "Enter a STEAM topic (e.g., PID Control, Photosynthesis, Ultrasonic Sensors)..."
          }
          className="w-full bg-lab-card border border-lab-border rounded-xl pl-12 pr-28 py-4 text-xs text-lab-text focus:outline-none focus:ring-2 focus:ring-purple-500/50 transition-all shadow-sm"
        />
        <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-lab-muted w-5 h-5" />
        <button
          type="submit"
          disabled={loading || !topic.trim()}
          className={cn(
            "absolute right-3 top-1/2 -translate-y-1/2 disabled:opacity-50 text-white px-4 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 shadow-md",
            assistMode === 'ai'
              ? "bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500"
              : "bg-lab-accent hover:bg-orange-600"
          )}
        >
          {loading ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : assistMode === 'ai' ? (
            <Sparkles className="w-3.5 h-3.5 text-purple-200" />
          ) : (
            <Zap className="w-3.5 h-3.5" />
          )}
          {assistMode === 'ai' ? 'AI Ask' : 'Lookup'}
        </button>
      </form>

      {/* Quick STEAM Topic Chips */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-[11px] text-lab-muted font-semibold">Suggested Topics:</span>
        {QUICK_TOPICS.map((item, idx) => (
          <button
            key={idx}
            type="button"
            onClick={() => {
              setTopic(item);
              generateContext(undefined, item);
            }}
            className="text-[11px] bg-black/40 hover:bg-white/10 text-slate-300 hover:text-white border border-lab-border px-2.5 py-1 rounded-lg transition-colors"
          >
            {item}
          </button>
        ))}
      </div>

      {error && (
        <div className="bg-amber-500/15 border border-amber-500/30 text-amber-300 rounded-xl p-3.5 text-xs flex items-center justify-between">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 text-amber-400" />
            <span>{error}</span>
          </div>
          <button onClick={() => setError(null)} className="px-2 py-0.5 hover:bg-white/10 rounded font-semibold text-xs text-amber-200">
            Dismiss
          </button>
        </div>
      )}

      <AnimatePresence>
        {result && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="space-y-4"
          >
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <Card
                icon={<Globe className="text-orange-400" />}
                title="Real-Life Industrial Application"
                content={result.application}
                delay={0}
              />
              <Card
                icon={<Lightbulb className="text-yellow-400" />}
                title="Memorable Living Analogy"
                content={result.analogy}
                delay={0.1}
              />
              <Card
                icon={<Atom className="text-cyan-400" />}
                title="Underlying Science & Physics"
                content={result.science}
                delay={0.2}
              />
            </div>

            {/* AI-Enhanced Career Link & Discussion Questions */}
            {(result.careerLink || (result.discussionQuestions && result.discussionQuestions.length > 0)) && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
                {result.careerLink && (
                  <Card
                    icon={<Briefcase className="text-purple-400" />}
                    title="Related STEAM Careers"
                    content={result.careerLink}
                    delay={0.3}
                  />
                )}
                {result.discussionQuestions && result.discussionQuestions.length > 0 && (
                  <motion.div
                    initial={{ opacity: 0, scale: 0.95 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ delay: 0.35 }}
                    className="bg-lab-card border border-lab-border rounded-xl p-5 space-y-3 hover:border-lab-accent/50 transition-colors"
                  >
                    <div className="flex items-center gap-2">
                      <HelpCircle className="text-emerald-400 w-4 h-4" />
                      <h3 className="text-xs font-bold uppercase tracking-wider text-lab-muted">Lab Discussion Questions</h3>
                    </div>
                    <ul className="text-xs space-y-2 text-slate-300">
                      {result.discussionQuestions.map((q, idx) => (
                        <li key={idx} className="flex items-start gap-2">
                          <span className="text-purple-400 font-bold">•</span>
                          <span>{q}</span>
                        </li>
                      ))}
                    </ul>
                  </motion.div>
                )}
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function Card({ icon, title, content, delay }: { icon: React.ReactNode, title: string, content: string, delay: number }) {
  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ delay }}
      className="bg-lab-card border border-lab-border rounded-xl p-5 space-y-3 hover:border-lab-accent/50 transition-colors"
    >
      <div className="flex items-center gap-2">
        {icon}
        <h3 className="text-xs font-bold uppercase tracking-wider text-lab-muted">{title}</h3>
      </div>
      <p className="text-xs sm:text-sm leading-relaxed text-slate-300">{content}</p>
    </motion.div>
  );
}

