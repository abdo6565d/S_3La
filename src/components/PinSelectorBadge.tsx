import React, { useState, useRef, useEffect } from 'react';
import { ChevronDown, Check, Zap, Cpu } from 'lucide-react';
import { cn } from '../lib/utils';
import { SELECTABLE_GPIO_PINS } from './PinOutConfigSidebar';

export interface PinSelectorBadgeProps {
  label?: string;
  currentPin: string;
  onChangePin: (newPin: string) => void;
  allowedTypes?: 'digital' | 'pwm' | 'analog' | 'all';
  className?: string;
  title?: string;
  compact?: boolean;
}

export default function PinSelectorBadge({
  label = 'Pin',
  currentPin,
  onChangePin,
  allowedTypes = 'all',
  className,
  title,
  compact = false
}: PinSelectorBadgeProps) {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  // Close when clicking outside
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isOpen]);

  // Clean pin format
  const formattedPin = currentPin.startsWith('D') || currentPin.startsWith('A') 
    ? currentPin 
    : `D${currentPin}`;

  const isPwm = ['D3', 'D5', 'D6', 'D9', 'D10', 'D11'].includes(formattedPin);
  const isAnalog = formattedPin.startsWith('A');

  // Filter selectable pins based on component requirements
  const filteredPins = SELECTABLE_GPIO_PINS.filter(p => {
    if (allowedTypes === 'pwm') return p.group === 'PWM Pins';
    if (allowedTypes === 'analog') return p.group === 'Analog Pins';
    if (allowedTypes === 'digital') return p.group === 'Digital Pins' || p.group === 'PWM Pins';
    return true;
  });

  return (
    <div className={cn("relative inline-block text-left", className)} ref={containerRef}>
      <button aria-label={title || `Customize ${label} (currently ${formattedPin})`}
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setIsOpen(!isOpen);
        }}
        title={title || `Customize ${label} (currently ${formattedPin})`}
        className={cn(
          "inline-flex items-center gap-1 font-mono font-bold transition-all rounded-md border",
          compact 
            ? "px-1.5 py-0.5 text-[10px]" 
            : "px-2 py-0.5 text-[11px]",
          isPwm 
            ? "bg-purple-500/20 text-purple-300 border-purple-500/40 hover:bg-purple-500/30" 
            : isAnalog 
            ? "bg-amber-500/20 text-amber-300 border-amber-500/40 hover:bg-amber-500/30" 
            : "bg-blue-500/20 text-blue-300 border-blue-500/40 hover:bg-blue-500/30"
        )}
      >
        <span className="text-[9px] opacity-75 font-sans font-medium">{label}:</span>
        <span>{formattedPin}</span>
        {isPwm && <span className="text-[9px] text-purple-400 font-bold" title="PWM Capable">~</span>}
        <ChevronDown className={cn("w-3 h-3 transition-transform text-white/60", isOpen && "rotate-180")} />
      </button>

      {isOpen && (
        <div 
          onClick={(e) => e.stopPropagation()}
          className="absolute right-0 top-full mt-1.5 w-56 max-h-64 overflow-y-auto bg-slate-900 border border-slate-700/80 rounded-xl shadow-2xl z-50 p-1.5 divide-y divide-white/5 backdrop-blur-md"
        >
          <div className="px-2 py-1 text-[10px] font-bold text-slate-400 flex items-center justify-between">
            <span className="flex items-center gap-1">
              <Cpu className="w-3 h-3 text-cyan-400" />
              <span>Select Arduino Pin</span>
            </span>
            <span className="font-mono text-cyan-400">{label}</span>
          </div>

          <div className="py-1 space-y-0.5">
            {filteredPins.map(pinDef => {
              const isSelected = pinDef.id === formattedPin;
              const isItemPwm = pinDef.group === 'PWM Pins';
              const isItemAnalog = pinDef.group === 'Analog Pins';

              return (
                <button
                  key={pinDef.id}
                  type="button"
                  onClick={() => {
                    onChangePin(pinDef.id);
                    setIsOpen(false);
                  }}
                  className={cn(
                    "w-full text-left px-2 py-1 rounded-lg text-xs font-mono flex items-center justify-between transition-colors",
                    isSelected 
                      ? "bg-blue-600 text-white font-bold" 
                      : "text-slate-300 hover:bg-white/10"
                  )}
                >
                  <span className="flex items-center gap-1.5">
                    <span className={cn(
                      "w-1.5 h-1.5 rounded-full",
                      isItemPwm ? "bg-purple-400" : isItemAnalog ? "bg-amber-400" : "bg-blue-400"
                    )} />
                    <span>{pinDef.id}</span>
                    {isItemPwm && <span className="text-[9px] text-purple-300 font-sans font-bold">PWM</span>}
                    {isItemAnalog && <span className="text-[9px] text-amber-300 font-sans font-bold">ADC</span>}
                  </span>

                  {isSelected && <Check className="w-3.5 h-3.5 text-white" />}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
