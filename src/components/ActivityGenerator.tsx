import React, { useState, useEffect } from 'react';
import { Rocket, Loader2, CheckCircle2, Clock, Trophy, AlertCircle, Zap, Sparkles, Bug, FileCheck, Copy, Check } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import { motion, AnimatePresence } from 'motion/react';
import { SavedProject, POPULAR_COMPONENTS } from '../constants';
import { generateActivitiesLocal } from '../lib/selfProcessingEngine';
import { cn } from '../lib/utils';

interface ActivityGeneratorProps {
  currentProject?: SavedProject | null;
}

export default function ActivityGenerator({ currentProject }: ActivityGeneratorProps) {
  const [loading, setLoading] = useState(false);
  const [customFocus, setCustomFocus] = useState('');
  const [copied, setCopied] = useState(false);

  // Assist Mode state: AI Assistant (Gemini) vs Self-Processing
  const [assistMode, setAssistMode] = useState<'ai' | 'self-processing'>(() => {
    const saved = localStorage.getItem('steam_assist_mode');
    return (saved === 'ai' || saved === 'self-processing') ? saved : 'ai';
  });

  useEffect(() => {
    localStorage.setItem('steam_assist_mode', assistMode);
  }, [assistMode]);

  const [activities, setActivities] = useState<string | null>(() => {
    return currentProject ? generateActivitiesLocal(currentProject) : null;
  });
  const [error, setError] = useState<string | null>(null);

  const generateActivities = async () => {
    setLoading(true);
    setError(null);
    try {
      if (assistMode === 'ai') {
        const response = await fetch('/api/ai/generate-activities', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            currentProject,
            customFocus: customFocus.trim()
          })
        });

        const resData = await response.json();
        if (!response.ok || !resData.success) {
          throw new Error(resData.error || "Failed to generate AI activities.");
        }
        setActivities(resData.activities);
      } else {
        await new Promise(r => setTimeout(r, 80)); // Snappy UX feedback
        const localMarkdown = generateActivitiesLocal(currentProject);
        setActivities(localMarkdown);
      }
    } catch (err: any) {
      console.error("Activity generation failed:", err);
      const fallback = generateActivitiesLocal(currentProject);
      setActivities(fallback);
      setError(err?.message ? `Note: Showing local maker curriculum (${err.message})` : null);
    } finally {
      setLoading(false);
    }
  };

  const copyToClipboard = () => {
    if (!activities) return;
    navigator.clipboard.writeText(activities);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold flex items-center gap-2">
            <Rocket className="text-lab-accent w-5 h-5" />
            Level-Up Generator
          </h2>
          <p className="text-sm text-lab-muted">Pedagogical STEAM extension activities, debugging challenges & rubric for tinkers, engineers, and inventors</p>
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

      {/* Focus & Generator Trigger Bar */}
      <div className="bg-lab-card border border-lab-border rounded-2xl p-4 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 shadow-sm">
        <div className="flex-1">
          <input aria-label={
              assistMode === 'ai'
                ? "Optional custom challenge theme (e.g. 'Focus on edge detection algorithms', 'Battery saving modes', 'Autonomous navigation')..."
                : "Standard curriculum mode (generates 3 structured challenge tiers)"
            }
            type="text"
            value={customFocus}
            onChange={(e) => setCustomFocus(e.target.value)}
            placeholder={
              assistMode === 'ai'
                ? "Optional custom challenge theme (e.g. 'Focus on edge detection algorithms', 'Battery saving modes', 'Autonomous navigation')..."
                : "Standard curriculum mode (generates 3 structured challenge tiers)"
            }
            disabled={assistMode === 'self-processing'}
            className="w-full bg-black/40 border border-lab-border rounded-xl px-3.5 py-2.5 text-xs text-lab-text focus:outline-none focus:ring-2 focus:ring-purple-500/50 disabled:opacity-50"
          />
        </div>

        <button
          onClick={generateActivities}
          disabled={loading}
          className={cn(
            "text-white px-5 py-2.5 rounded-xl font-bold flex items-center justify-center gap-2 transition-all shadow-lg text-xs shrink-0",
            assistMode === 'ai'
              ? "bg-gradient-to-r from-purple-600 via-indigo-600 to-pink-600 hover:from-purple-500 hover:to-pink-500 shadow-purple-600/30"
              : "bg-lab-accent hover:bg-orange-600 shadow-lab-accent/20"
          )}
        >
          {loading ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : assistMode === 'ai' ? (
            <Sparkles className="w-4 h-4 text-purple-200" />
          ) : (
            <Zap className="w-4 h-4 text-amber-200" />
          )}
          <span>{assistMode === 'ai' ? 'Generate AI STEAM Challenges' : 'Compile Local Challenges'}</span>
        </button>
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
        {activities && (
          <motion.div
            initial={{ opacity: 0, scale: 0.98 }}
            animate={{ opacity: 1, scale: 1 }}
            className="bg-lab-card border border-lab-border rounded-2xl p-8 relative overflow-hidden space-y-6 shadow-sm"
          >
            <div className={cn(
              "absolute top-0 left-0 w-1.5 h-full",
              assistMode === 'ai' ? "bg-gradient-to-b from-purple-500 to-indigo-500" : "bg-lab-accent"
            )} />
            
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-lab-border pb-6">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 flex-1">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-orange-500/10 flex items-center justify-center border border-orange-500/20">
                    <Clock className="text-orange-400 w-5 h-5" />
                  </div>
                  <div>
                    <div className="text-[10px] uppercase font-bold text-lab-muted">Tinkerer</div>
                    <div className="text-xs font-semibold">10 Minutes (Rapid Test)</div>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-purple-500/10 flex items-center justify-center border border-purple-500/20">
                    <Trophy className="text-purple-400 w-5 h-5" />
                  </div>
                  <div>
                    <div className="text-[10px] uppercase font-bold text-lab-muted">Engineer</div>
                    <div className="text-xs font-semibold">20 Minutes (Refine Code)</div>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-emerald-500/10 flex items-center justify-center border border-emerald-500/20">
                    <Rocket className="text-emerald-400 w-5 h-5" />
                  </div>
                  <div>
                    <div className="text-[10px] uppercase font-bold text-lab-muted">Inventor</div>
                    <div className="text-xs font-semibold">Open-Ended Prototype</div>
                  </div>
                </div>
              </div>

              <button aria-label="Copy markdown lesson plan to clipboard"
                type="button"
                onClick={copyToClipboard}
                className="self-end sm:self-auto flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-lab-border text-xs text-lab-text hover:bg-white/10 transition-colors"
                title="Copy markdown lesson plan to clipboard"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5 text-lab-muted" />}
                <span>{copied ? 'Copied' : 'Copy Lab Plan'}</span>
              </button>
            </div>

            <div className="markdown-body prose prose-invert max-w-none text-xs sm:text-sm leading-relaxed text-slate-200">
              <ReactMarkdown>{activities}</ReactMarkdown>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {!activities && !loading && (
        <div className="border-2 border-dashed border-lab-border rounded-2xl p-12 text-center space-y-4">
          <div className="w-16 h-16 bg-lab-card rounded-full flex items-center justify-center mx-auto border border-lab-border">
            <CheckCircle2 className="text-lab-muted w-8 h-8" />
          </div>
          <p className="text-lab-muted text-xs max-w-xs mx-auto">
            When a student finishes their core circuit task, click the button above to generate extension challenges, debugging scenarios, and rubrics.
          </p>
        </div>
      )}
    </div>
  );
}

