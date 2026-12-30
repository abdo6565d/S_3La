import React, { useState } from 'react';
import { Shield, User, Lock, ArrowRight, CheckCircle2, AlertCircle, X, Sparkles } from 'lucide-react';
import { authenticateUser, loadAllUsers } from '../../lib/authStore';
import { UserAccount } from '../../types/auth';

interface SignInModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccessfulLogin: (user: UserAccount) => void;
}

export const SignInModal: React.FC<SignInModalProps> = ({ isOpen, onClose, onSuccessfulLogin }) => {
  const [usernameInput, setUsernameInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!isOpen) return null;

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setIsSubmitting(true);

    setTimeout(() => {
      const res = authenticateUser(usernameInput, passwordInput);
      setIsSubmitting(false);
      if (res.success && res.user) {
        onSuccessfulLogin(res.user);
        onClose();
      } else {
        setErrorMsg(res.error || 'Authentication failed.');
      }
    }, 400);
  };

  const handleQuickDemoLogin = (username: string, pass: string) => {
    setUsernameInput(username);
    setPasswordInput(pass);
    const res = authenticateUser(username, pass);
    if (res.success && res.user) {
      onSuccessfulLogin(res.user);
      onClose();
    } else {
      setErrorMsg(res.error || 'Quick login failed.');
    }
  };

  return (
    <div role="dialog" aria-modal="true" aria-label="Sign in" className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-in fade-in">
      <div className="bg-slate-900 border border-slate-700/80 rounded-2xl w-full max-w-md overflow-hidden shadow-2xl relative">
        
        {/* Header */}
        <div className="bg-gradient-to-r from-indigo-950 via-slate-900 to-sky-950 p-6 border-b border-slate-800 relative">
          <button 
            onClick={onClose}
            className="absolute top-4 right-4 text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800/80 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>

          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-indigo-500 to-sky-500 flex items-center justify-center shadow-lg shadow-indigo-500/30 text-white font-bold text-xl">
              <Shield className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-white flex items-center gap-2">
                STEAM Lab Sign In
              </h2>
              <p className="text-xs text-slate-400">
                Access your circuits, components, and workspaces
              </p>
            </div>
          </div>
        </div>

        {/* Body */}
        <div className="p-6 space-y-6">
          {errorMsg && (
            <div className="flex items-center gap-2.5 p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs font-medium">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
              <span>{errorMsg}</span>
            </div>
          )}

          <form onSubmit={handleLogin} className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
                <User className="w-3.5 h-3.5 text-indigo-400" />
                Username or Email
              </label>
              <input aria-label="e.g. admin or student" 
                type="text" 
                value={usernameInput}
                onChange={(e) => setUsernameInput(e.target.value)}
                placeholder="e.g. admin or student"
                required
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder:text-slate-600 focus:outline-none focus:border-sky-500 transition-colors font-medium"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5 text-sky-400" />
                Password
              </label>
              <input aria-label="••••••••" 
                type="password" 
                value={passwordInput}
                onChange={(e) => setPasswordInput(e.target.value)}
                placeholder="••••••••"
                required
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder:text-slate-600 focus:outline-none focus:border-sky-500 transition-colors font-medium"
              />
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-indigo-600 to-sky-600 hover:from-indigo-500 hover:to-sky-500 text-white font-bold text-sm shadow-lg shadow-indigo-500/25 transition-all flex items-center justify-center gap-2 group disabled:opacity-50"
            >
              <span>{isSubmitting ? 'Signing In...' : 'Sign In to Workspace'}</span>
              <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
            </button>
          </form>

          {/* Quick Demo Accounts */}
          <div className="pt-4 border-t border-slate-800 space-y-3">
            <div className="flex items-center justify-between text-xs text-slate-400 font-semibold">
              <span className="flex items-center gap-1">
                <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                Quick Demo Access:
              </span>
              <span className="text-[10px] text-slate-500">Click to instantly login</span>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => handleQuickDemoLogin('admin', 'admin123')}
                className="p-3 rounded-xl bg-indigo-950/60 border border-indigo-800/60 hover:bg-indigo-900/60 text-left transition-all group"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-indigo-300 group-hover:text-white">Admin Account</span>
                  <Shield className="w-3.5 h-3.5 text-indigo-400" />
                </div>
                <p className="text-[10px] text-slate-400 mt-1 font-mono">admin / admin123</p>
                <div className="text-[10px] text-indigo-400 mt-1 font-semibold flex items-center gap-1">
                  <span>Full Privileges</span>
                </div>
              </button>

              <button
                type="button"
                onClick={() => handleQuickDemoLogin('student', 'student123')}
                className="p-3 rounded-xl bg-sky-950/60 border border-sky-800/60 hover:bg-sky-900/60 text-left transition-all group"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-sky-300 group-hover:text-white">Normal User</span>
                  <User className="w-3.5 h-3.5 text-sky-400" />
                </div>
                <p className="text-[10px] text-slate-400 mt-1 font-mono">student / student123</p>
                <div className="text-[10px] text-sky-400 mt-1 font-semibold flex items-center gap-1">
                  <span>Standard Access</span>
                </div>
              </button>
            </div>
          </div>

        </div>

      </div>
    </div>
  );
};
