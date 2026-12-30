import React, { useState, useEffect, useRef } from 'react';
import QRCode from 'qrcode';
import { 
  X, Copy, Check, QrCode, Link as LinkIcon, Download, 
  ExternalLink, Sparkles, User, MessageSquare, Send, CheckCircle2,
  Cpu, FileText, Share2, AlertCircle, Loader2
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { SavedProject } from '../constants';
import { UnifiedRuleConfig } from '../types/ruleEngine';
import { createServerShare, serializeProjectState } from '../lib/shareProject';
import { cn } from '../lib/utils';

interface ShareProjectModalProps {
  isOpen: boolean;
  onClose: () => void;
  project: SavedProject;
  ruleConfig?: UnifiedRuleConfig;
}

export default function ShareProjectModal({
  isOpen,
  onClose,
  project,
  ruleConfig
}: ShareProjectModalProps) {
  const [studentName, setStudentName] = useState(() => {
    return localStorage.getItem('steam_student_name') || '';
  });
  const [studentNotes, setStudentNotes] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [shareUrl, setShareUrl] = useState('');
  const [shareId, setShareId] = useState('');
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedSummary, setCopiedSummary] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState('');
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // Generate or regenerate share URL and QR code whenever modal opens or student metadata changes
  useEffect(() => {
    if (!isOpen) return;

    let isMounted = true;
    setIsGenerating(true);

    const generateShare = async () => {
      try {
        const { shareId: newId, shareUrl: newUrl } = await createServerShare(project, {
          studentName,
          studentNotes,
          ruleConfig
        });

        if (!isMounted) return;

        setShareId(newId);
        setShareUrl(newUrl);

        // Generate QR code onto canvas and as data URL
        if (canvasRef.current) {
          await QRCode.toCanvas(canvasRef.current, newUrl, {
            width: 240,
            margin: 2,
            color: {
              dark: '#000000',
              light: '#ffffff'
            }
          });
        }

        const dataUrl = await QRCode.toDataURL(newUrl, {
          width: 500,
          margin: 2,
          color: {
            dark: '#0a0d14',
            light: '#ffffff'
          }
        });

        if (isMounted) {
          setQrDataUrl(dataUrl);
          setIsGenerating(false);
        }
      } catch (err) {
        console.error('Failed to create QR code / share URL', err);
        // Fallback: build client-side hash URL
        const fallbackB64 = serializeProjectState(project, {
          studentName,
          studentNotes,
          ruleConfig
        });
        const fallbackUrl = `${window.location.origin}/#share=${fallbackB64}`;
        if (isMounted) {
          setShareUrl(fallbackUrl);
          try {
            if (canvasRef.current) {
              await QRCode.toCanvas(canvasRef.current, fallbackUrl, {
                width: 240,
                margin: 2
              });
            }
          } catch {}
          setIsGenerating(false);
        }
      }
    };

    const timer = setTimeout(() => {
      generateShare();
    }, 150);

    return () => {
      isMounted = false;
      clearTimeout(timer);
    };
  }, [isOpen, project, studentName, studentNotes, ruleConfig]);

  const handleCopyLink = async () => {
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2200);
    } catch (err) {
      console.error('Failed to copy', err);
    }
  };

  const handleDownloadQr = () => {
    if (!qrDataUrl) return;
    const cleanProjectName = (project.name || 'steam_project')
      .toLowerCase()
      .replace(/[^a-z0-9_-]/g, '_');
    const a = document.createElement('a');
    a.href = qrDataUrl;
    a.download = `${cleanProjectName}_qr_code.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const handleCopySubmissionText = async () => {
    const componentList = project.selectedComponentIds?.join(', ') || 'Standard components';
    const text = `📋 **STEAM Project Submission**
👤 **Student:** ${studentName || 'Anonymous Student'}
🏷️ **Project:** ${project.name}
🎯 **Mission / Purpose:** ${project.intent}
🧩 **Components:** ${componentList}
${studentNotes ? `📝 **Notes:** ${studentNotes}\n` : ''}🔗 **Live Project & Simulation Link:** ${shareUrl}
(Open link or scan QR code in any browser to review circuit, breadboard steps, and live simulation)`;

    try {
      await navigator.clipboard.writeText(text);
      setCopiedSummary(true);
      setTimeout(() => setCopiedSummary(false), 2500);
    } catch (err) {
      console.error('Failed to copy summary', err);
    }
  };

  const handleStudentNameChange = (val: string) => {
    setStudentName(val);
    localStorage.setItem('steam_student_name', val);
  };

  if (!isOpen) return null;

  return (
    <div role="dialog" aria-modal="true" aria-label="Share project" className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md overflow-y-auto">
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 15 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 15 }}
        className="bg-lab-card border border-lab-border rounded-2xl w-full max-w-2xl overflow-hidden shadow-2xl my-8 flex flex-col"
      >
        {/* Modal Header */}
        <div className="flex items-center justify-between p-6 border-b border-lab-border bg-gradient-to-r from-purple-950/30 via-black/40 to-cyan-950/30">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-purple-500/20 border border-purple-500/30 flex items-center justify-center text-purple-400">
              <Share2 className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-lg font-bold text-white tracking-wide">Share Project with Instructor</h3>
                <span className="text-[10px] bg-purple-500/20 text-purple-300 font-mono px-2 py-0.5 rounded-full border border-purple-500/30">
                  QR & URL
                </span>
              </div>
              <p className="text-xs text-lab-muted">
                Unique serialized project snapshot for instant live review, grading, and testing
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-lg bg-white/5 hover:bg-white/10 text-lab-muted hover:text-white flex items-center justify-center transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 space-y-6 overflow-y-auto max-h-[calc(85vh-140px)]">
          {/* Project Summary Banner */}
          <div className="bg-black/40 border border-lab-border rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <h4 className="font-bold text-sm text-white">{project.name}</h4>
                <span className="text-[10px] bg-lab-accent/20 text-lab-accent font-semibold px-2 py-0.5 rounded">
                  {project.selectedComponentIds?.length || 0} Components
                </span>
              </div>
              <p className="text-xs text-lab-muted mt-1 line-clamp-1 italic">
                "{project.intent || 'Custom Arduino Project'}"
              </p>
            </div>
            <div className="flex items-center gap-2 text-[11px] text-emerald-400 shrink-0">
              <CheckCircle2 className="w-4 h-4" />
              <span>Full State Serialized</span>
            </div>
          </div>

          {/* Student Attribution Inputs */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
                <User className="w-3.5 h-3.5 text-lab-accent" />
                Student / Team Name
              </label>
              <input aria-label="e.g. Maya Chen / Group 3"
                type="text"
                placeholder="e.g. Maya Chen / Group 3"
                value={studentName}
                onChange={(e) => handleStudentNameChange(e.target.value)}
                className="w-full bg-black/50 border border-lab-border rounded-xl px-3.5 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-lab-accent"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
                <MessageSquare className="w-3.5 h-3.5 text-cyan-400" />
                Submission Note for Instructor
              </label>
              <input aria-label="e.g. Set buzzer threshold to 20cm as requested"
                type="text"
                placeholder="e.g. Set buzzer threshold to 20cm as requested"
                value={studentNotes}
                onChange={(e) => setStudentNotes(e.target.value)}
                className="w-full bg-black/50 border border-lab-border rounded-xl px-3.5 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400"
              />
            </div>
          </div>

          {/* QR Code and Sharing Actions Grid */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-6 bg-black/30 border border-lab-border rounded-2xl p-5">
            {/* QR Code Canvas */}
            <div className="md:col-span-5 flex flex-col items-center justify-center p-3 bg-white/5 rounded-xl border border-white/10 text-center space-y-3">
              <div className="p-3 bg-white rounded-xl shadow-lg relative group">
                <canvas ref={canvasRef} className="rounded-lg w-[190px] h-[190px]" />
                {isGenerating && (
                  <div className="absolute inset-0 bg-white/90 backdrop-blur-xs flex items-center justify-center rounded-xl">
                    <Loader2 className="w-8 h-8 text-purple-600 animate-spin" />
                  </div>
                )}
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-center gap-1.5 text-xs font-bold text-white">
                  <QrCode className="w-3.5 h-3.5 text-purple-400" />
                  <span>Scan with Phone or Tablet</span>
                </div>
                <p className="text-[11px] text-lab-muted">
                  Instructors can point their camera to review circuit & simulation instantly.
                </p>
              </div>

              <button
                type="button"
                onClick={handleDownloadQr}
                disabled={!qrDataUrl || isGenerating}
                className="w-full py-1.5 px-3 bg-white/5 hover:bg-white/15 border border-white/10 rounded-lg text-xs font-medium text-slate-300 hover:text-white flex items-center justify-center gap-1.5 transition-all"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download QR Image (.png)</span>
              </button>
            </div>

            {/* URL & Quick Actions */}
            <div className="md:col-span-7 flex flex-col justify-between space-y-4">
              <div className="space-y-3">
                <label className="text-xs font-bold text-white flex items-center gap-1.5 uppercase tracking-wider">
                  <LinkIcon className="w-3.5 h-3.5 text-lab-accent" />
                  Unique Shareable Project URL
                </label>

                {/* Readonly URL Box */}
                <div className="relative">
                  <input
                    type="text"
                    readOnly
                    value={shareUrl || 'Generating unique link...'}
                    className="w-full bg-black/60 border border-lab-border text-slate-300 font-mono text-[11px] rounded-xl pl-3 pr-24 py-2.5 focus:outline-none"
                    onClick={(e) => (e.target as HTMLInputElement).select()}
                  />
                  <button
                    type="button"
                    onClick={handleCopyLink}
                    className={cn(
                      "absolute right-1.5 top-1/2 -translate-y-1/2 px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all shadow-sm",
                      copiedLink 
                        ? "bg-emerald-500 text-black font-extrabold" 
                        : "bg-lab-accent hover:bg-orange-600 text-white"
                    )}
                  >
                    {copiedLink ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedLink ? 'Copied!' : 'Copy'}</span>
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <a
                    href={shareUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex-1 py-2 px-3 bg-white/5 hover:bg-white/10 border border-white/10 rounded-xl text-xs font-semibold text-slate-300 hover:text-white flex items-center justify-center gap-1.5 transition-all"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Test Open in New Tab</span>
                  </a>

                  <button
                    type="button"
                    onClick={handleCopySubmissionText}
                    className={cn(
                      "flex-1 py-2 px-3 rounded-xl text-xs font-semibold border flex items-center justify-center gap-1.5 transition-all",
                      copiedSummary 
                        ? "bg-emerald-500/20 text-emerald-300 border-emerald-500/40" 
                        : "bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-300 border-cyan-500/30"
                    )}
                  >
                    {copiedSummary ? <Check className="w-3.5 h-3.5" /> : <FileText className="w-3.5 h-3.5" />}
                    <span>{copiedSummary ? 'Summary Copied!' : 'Copy Submission Slip'}</span>
                  </button>
                </div>
              </div>

              {/* What Instructor Receives Info */}
              <div className="bg-purple-500/10 border border-purple-500/20 rounded-xl p-3.5 space-y-1.5">
                <div className="flex items-center gap-1.5 text-xs font-bold text-purple-300">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Instructor Review Guarantee</span>
                </div>
                <p className="text-[11px] text-slate-300 leading-relaxed">
                  When your instructor scans the QR code or clicks your link, this exact circuit configuration, sensor thresholds, sequential breadboard wiring steps, and interactive hardware simulator will load instantly in their browser with zero setup required.
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="p-4 border-t border-lab-border bg-black/40 flex items-center justify-between">
          <span className="text-[11px] text-lab-muted font-mono">
            {shareId ? `ID: ${shareId}` : 'Ready to share'}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 bg-lab-card hover:bg-white/10 border border-lab-border text-white text-xs font-bold rounded-xl transition-all"
          >
            Done
          </button>
        </div>
      </motion.div>
    </div>
  );
}
