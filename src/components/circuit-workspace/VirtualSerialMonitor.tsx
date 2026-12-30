import React, { useState, useEffect, useRef, useCallback } from 'react';
import { 
  Terminal, Play, Square, Trash2, Send, ArrowDownCircle, 
  Clock, Download, Copy, Check, AlertTriangle, Radio,
  Maximize2, Minimize2, ExternalLink, RefreshCw, Zap, ShieldAlert,
  ChevronDown, HelpCircle, CornerDownLeft
} from 'lucide-react';
import { 
  BaudRate, 
  LineEnding, 
  SerialMessage, 
  STANDARD_BAUD_RATES, 
  LINE_ENDING_OPTIONS 
} from '../../types/serialMonitor';
import { serialBridge } from '../../lib/serialCommunicationBridge';
import { cn } from '../../lib/utils';

interface VirtualSerialMonitorProps {
  isSimulating: boolean;
  onToggleSimulation?: () => void;
  detectedSketchBaudRate?: number;
  variant?: 'docked' | 'floating';
  onToggleDock?: () => void;
  onCloseFloating?: () => void;
  /** Boards on the canvas: with more than one, a selector switches whose
   *  Serial Monitor is shown (and whose RX typed text goes to). */
  mcuOptions?: Array<{ id: string; label: string }>;
}

export const VirtualSerialMonitor: React.FC<VirtualSerialMonitorProps> = ({
  isSimulating,
  onToggleSimulation,
  detectedSketchBaudRate = 9600,
  variant = 'docked',
  onToggleDock,
  onCloseFloating,
  mcuOptions
}) => {
  const [selectedMcuId, setSelectedMcuId] = useState<string | undefined>(undefined);
  const activeMcuId = mcuOptions?.some(o => o.id === selectedMcuId)
    ? selectedMcuId
    : mcuOptions?.[0]?.id;
  const [allMessages, setAllMessages] = useState<SerialMessage[]>(() => serialBridge.getMessages());
  // This board's lines plus system messages; other boards stay separate.
  const messages = activeMcuId
    ? allMessages.filter(m => !m.mcuId || m.mcuId === activeMcuId)
    : allMessages;
  const [inputText, setInputText] = useState('');
  const [baudRate, setBaudRate] = useState<BaudRate>(() => serialBridge.getBaudRate());
  const [lineEnding, setLineEnding] = useState<LineEnding>(() => serialBridge.getLineEnding());
  const [autoScroll, setAutoScroll] = useState(true);
  const [showTimestamps, setShowTimestamps] = useState(true);
  const [copied, setCopied] = useState(false);
  const [commandHistory, setCommandHistory] = useState<string[]>([]);
  const [historyIndex, setHistoryIndex] = useState<number>(-1);

  const outputContainerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Subscribe to serialBridge messages in real time
  useEffect(() => {
    // Initial sync
    setAllMessages(serialBridge.getMessages());

    const unsubscribe = serialBridge.subscribeMessages((newMsg) => {
      setAllMessages(prev => [...prev.slice(-499), newMsg]);
    });

    return unsubscribe;
  }, []);

  // Sync simulation connection status to bridge
  useEffect(() => {
    serialBridge.setConnected(isSimulating, detectedSketchBaudRate);
  }, [isSimulating, detectedSketchBaudRate]);

  // Handle auto-scroll
  useEffect(() => {
    if (autoScroll && outputContainerRef.current) {
      outputContainerRef.current.scrollTop = outputContainerRef.current.scrollHeight;
    }
  }, [messages, autoScroll]);

  // Handle Baud Rate Change
  const handleBaudChange = (newBaud: BaudRate) => {
    setBaudRate(newBaud);
    serialBridge.setBaudRate(newBaud);
  };

  // Handle Line Ending Change
  const handleLineEndingChange = (newEnding: LineEnding) => {
    setLineEnding(newEnding);
    serialBridge.setLineEnding(newEnding);
  };

  // Handle Clear
  const handleClear = () => {
    serialBridge.clearMessages(activeMcuId);
    setAllMessages(serialBridge.getMessages());
  };

  // Handle Send
  const handleSend = () => {
    if (!inputText.trim() && lineEnding === 'none') return;
    
    const textToSend = inputText;
    serialBridge.sendFromUser(textToSend, lineEnding, activeMcuId);

    // Save to command history
    if (textToSend.trim()) {
      setCommandHistory(prev => [...prev.filter(c => c !== textToSend.trim()), textToSend.trim()]);
    }
    setHistoryIndex(-1);
    setInputText('');

    // Refocus input
    inputRef.current?.focus();
  };

  // Keyboard navigation for Command History (Up / Down)
  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleSend();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (commandHistory.length === 0) return;
      const nextIndex = historyIndex === -1 ? commandHistory.length - 1 : Math.max(0, historyIndex - 1);
      setHistoryIndex(nextIndex);
      setInputText(commandHistory[nextIndex]);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (historyIndex === -1) return;
      const nextIndex = historyIndex + 1;
      if (nextIndex >= commandHistory.length) {
        setHistoryIndex(-1);
        setInputText('');
      } else {
        setHistoryIndex(nextIndex);
        setInputText(commandHistory[nextIndex]);
      }
    }
  };

  // Copy output to clipboard
  const handleCopyOutput = () => {
    const fullText = messages.map(m => {
      const timePrefix = showTimestamps ? `[${m.timestamp}] ` : '';
      const dirPrefix = m.type === 'outgoing' ? '> ' : '';
      return `${timePrefix}${dirPrefix}${m.text}`;
    }).join('\n');

    navigator.clipboard.writeText(fullText);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  // Quick preset test commands for students
  const handleQuickCommand = (cmd: string) => {
    setInputText(cmd);
    inputRef.current?.focus();
  };

  // Check if baud rate matches sketch
  const isBaudMismatch = isSimulating && detectedSketchBaudRate && detectedSketchBaudRate !== baudRate;

  return (
    <div className={cn(
      "flex flex-col bg-slate-950 text-slate-100 select-none overflow-hidden",
      variant === 'docked' ? "h-full w-full" : "h-full w-full rounded-xl border border-slate-700 shadow-2xl"
    )}>
      {/* 1. HEADER CONTROLS BAR (Classic Arduino IDE Styling) */}
      <div className="bg-slate-900 border-b border-slate-800 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs shrink-0">
        {/* Left: Port & Connection Status */}
        <div className="flex items-center gap-2.5">
          <div className="flex items-center gap-1.5 font-mono font-bold">
            <Terminal className="w-4 h-4 text-sky-400" />
            <span className="text-white tracking-wide">Serial Monitor</span>
            <span className="text-[10px] text-slate-500 font-normal">/dev/ttyACM0 (COM3)</span>
          </div>

          <div className="w-px h-3.5 bg-slate-800" />

          {/* Connection Status Badge */}
          <div className={cn(
            "flex items-center gap-1.5 px-2 py-0.5 rounded-full border text-[10px] font-mono font-semibold transition-all",
            isSimulating 
              ? "bg-emerald-950/70 border-emerald-500/40 text-emerald-300"
              : "bg-slate-900 border-slate-800 text-slate-500"
          )}>
            <span className={cn(
              "w-2 h-2 rounded-full",
              isSimulating ? "bg-emerald-400 animate-pulse shadow-xs shadow-emerald-400" : "bg-slate-600"
            )} />
            <span>{isSimulating ? 'ONLINE (RUNNING)' : 'DISCONNECTED'}</span>
          </div>

          {/* Baud Rate Mismatch Warning Badge */}
          {isBaudMismatch && (
            <button aria-label={`Sketch code specified Serial.begin(${detectedSketchBaudRate}); click to auto-match.`}
              onClick={() => handleBaudChange(detectedSketchBaudRate as BaudRate)}
              className="flex items-center gap-1 px-2 py-0.5 rounded bg-amber-500/20 border border-amber-500/50 text-amber-300 text-[10px] font-mono hover:bg-amber-500/30 transition-all"
              title={`Sketch code specified Serial.begin(${detectedSketchBaudRate}); click to auto-match.`}
            >
              <AlertTriangle className="w-3 h-3 text-amber-400" />
              <span>Mismatch! Match {detectedSketchBaudRate} baud</span>
            </button>
          )}
        </div>

        {/* Board selector: one Serial Monitor per Arduino */}
        {mcuOptions && mcuOptions.length > 1 && (
          <div className="flex items-center gap-1" role="tablist" aria-label="Arduino Serial Monitor">
            {mcuOptions.map(opt => (
              <button aria-label={`Serial Monitor of ${opt.label}`}
                key={opt.id}
                role="tab"
                aria-selected={opt.id === activeMcuId}
                onClick={() => setSelectedMcuId(opt.id)}
                className={cn(
                  "px-2 py-0.5 rounded text-[11px] font-semibold border transition-colors",
                  opt.id === activeMcuId
                    ? "bg-sky-500/20 border-sky-500/60 text-sky-200"
                    : "bg-slate-950 border-slate-700 text-slate-400 hover:text-slate-200"
                )}
                title={`Serial Monitor of ${opt.label}`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        )}

        {/* Right: Controls & Selectors */}
        <div className="flex items-center gap-2 flex-wrap">
          {/* Timestamps Toggle */}
          <label className="flex items-center gap-1 text-[11px] text-slate-400 hover:text-slate-200 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={showTimestamps}
              onChange={(e) => setShowTimestamps(e.target.checked)}
              className="rounded bg-slate-950 border-slate-700 text-sky-500 focus:ring-0 focus:ring-offset-0 w-3 h-3 cursor-pointer"
            />
            <Clock className="w-3 h-3 text-slate-500" />
            <span>Timestamp</span>
          </label>

          {/* Auto-scroll Toggle */}
          <label className="flex items-center gap-1 text-[11px] text-slate-400 hover:text-slate-200 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={autoScroll}
              onChange={(e) => setAutoScroll(e.target.checked)}
              className="rounded bg-slate-950 border-slate-700 text-sky-500 focus:ring-0 focus:ring-offset-0 w-3 h-3 cursor-pointer"
            />
            <ArrowDownCircle className="w-3 h-3 text-slate-500" />
            <span>Auto-scroll</span>
          </label>

          <div className="w-px h-3.5 bg-slate-800" />

          {/* Line Ending Selector */}
          <div className="flex items-center gap-1">
            <select aria-label="Line ending delimiter appended to sent data"
              value={lineEnding}
              onChange={(e) => handleLineEndingChange(e.target.value as LineEnding)}
              className="bg-slate-950 border border-slate-700 hover:border-slate-600 rounded px-2 py-0.5 text-[11px] font-mono text-slate-200 focus:outline-hidden focus:border-sky-500 transition-colors"
              title="Line ending delimiter appended to sent data"
            >
              {LINE_ENDING_OPTIONS.map(opt => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          {/* Baud Rate Dropdown */}
          <div className="flex items-center gap-1">
            <select aria-label="UART Serial Baud Rate (Bits per second)"
              value={baudRate}
              onChange={(e) => handleBaudChange(parseInt(e.target.value, 10) as BaudRate)}
              className={cn(
                "rounded px-2 py-0.5 text-[11px] font-mono font-semibold focus:outline-hidden transition-colors border",
                isBaudMismatch 
                  ? "bg-amber-950/80 border-amber-600 text-amber-200"
                  : "bg-slate-950 border-slate-700 hover:border-slate-600 text-sky-300"
              )}
              title="UART Serial Baud Rate (Bits per second)"
            >
              {STANDARD_BAUD_RATES.map(rate => (
                <option key={rate} value={rate}>
                  {rate} baud {rate === detectedSketchBaudRate ? '★' : ''}
                </option>
              ))}
            </select>
          </div>

          <div className="w-px h-3.5 bg-slate-800" />

          {/* Copy Output Button */}
          <button aria-label="Copy all serial log messages"
            onClick={handleCopyOutput}
            className="p-1 rounded text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
            title="Copy all serial log messages"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
          </button>

          {/* Clear Output Button */}
          <button aria-label="Clear output text (Ctrl+L)"
            onClick={handleClear}
            className="p-1 rounded text-slate-400 hover:text-rose-400 hover:bg-slate-800 transition-colors"
            title="Clear output text (Ctrl+L)"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>

          {/* Dock / Undock Pop-out Toggle */}
          {onToggleDock && (
            <button aria-label={variant === 'docked' ? "Pop out to floating window" : "Dock into bottom drawer"}
              onClick={onToggleDock}
              className="p-1 rounded text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
              title={variant === 'docked' ? "Pop out to floating window" : "Dock into bottom drawer"}
            >
              {variant === 'docked' ? <ExternalLink className="w-3.5 h-3.5" /> : <Minimize2 className="w-3.5 h-3.5" />}
            </button>
          )}

          {/* Close if floating */}
          {variant === 'floating' && onCloseFloating && (
            <button aria-label="Close floating monitor"
              onClick={onCloseFloating}
              className="p-1 rounded text-slate-400 hover:text-rose-400 hover:bg-slate-800 transition-colors"
              title="Close floating monitor"
            >
              &times;
            </button>
          )}
        </div>
      </div>

      {/* 2. TEXT DISPLAY AREA (Monospace Terminal Screen) */}
      <div 
        ref={outputContainerRef}
        className="flex-1 p-3 overflow-y-auto font-mono text-xs space-y-1 bg-slate-950/95 selection:bg-sky-500/30 min-h-0"
      >
        {messages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center p-6 text-slate-600 space-y-2 select-none">
            <Terminal className="w-8 h-8 text-slate-800" />
            <p className="font-semibold text-slate-500">Virtual Serial Monitor Ready</p>
            <p className="text-[11px] max-w-md text-slate-600">
              {isSimulating 
                ? "Microcontroller loop running. Serial.print() outputs will appear here in real time."
                : "Simulation is currently paused or idle. Click 'Compile Circuit' or 'Run' to establish connection."}
            </p>
            <div className="pt-2 flex items-center gap-2">
              <span className="text-[10px] bg-slate-900 border border-slate-800 px-2 py-1 rounded text-slate-400">
                Serial.begin({baudRate});
              </span>
              <span className="text-[10px] bg-slate-900 border border-slate-800 px-2 py-1 rounded text-slate-400">
                Serial.println("Hello STEAM!");
              </span>
            </div>
          </div>
        ) : (
          messages.map(msg => {
            const isOutgoing = msg.type === 'outgoing';
            const isSystem = msg.type === 'system';
            const isError = msg.type === 'error';
            const isWarning = msg.type === 'warning';

            return (
              <div 
                key={msg.id}
                className={cn(
                  "flex items-start gap-2 leading-relaxed px-1 py-0.5 rounded transition-colors group",
                  isOutgoing && "bg-sky-500/5 border-l-2 border-sky-400 text-sky-200",
                  isSystem && "text-slate-500 italic text-[11px]",
                  isError && "bg-rose-500/10 border-l-2 border-rose-500 text-rose-300 font-bold",
                  isWarning && "text-amber-300",
                  !isOutgoing && !isSystem && !isError && !isWarning && "text-slate-200 hover:bg-white/[0.02]"
                )}
              >
                {/* Timestamp */}
                {showTimestamps && (
                  <span className="text-slate-600 select-none shrink-0 text-[10px]">
                    [{msg.timestamp}]
                  </span>
                )}

                {/* Direction Indicator */}
                {isOutgoing ? (
                  <span className="text-sky-400 font-bold select-none shrink-0 flex items-center gap-0.5">
                    <span className="text-[10px] uppercase bg-sky-950/70 border border-sky-800 px-1 rounded text-sky-300 font-mono">
                      TX &gt;
                    </span>
                  </span>
                ) : isSystem ? (
                  <span className="text-purple-400 select-none shrink-0 text-[10px] uppercase font-bold">
                    [SYS]
                  </span>
                ) : isError ? (
                  <span className="text-rose-400 select-none shrink-0 text-[10px] uppercase font-bold">
                    [ERR]
                  </span>
                ) : (
                  <span className="text-emerald-500 select-none shrink-0 text-[10px] uppercase font-bold opacity-0 group-hover:opacity-100 transition-opacity">
                    RX
                  </span>
                )}

                {/* Actual Output Content */}
                <span className={cn(
                  "flex-1 whitespace-pre-wrap break-all",
                  isOutgoing ? "text-sky-100 font-medium" : "text-slate-200"
                )}>
                  {msg.text}
                </span>

                {/* Byte Count Preview (Hover) */}
                {msg.bytesCount !== undefined && (
                  <span className="hidden group-hover:inline text-[9px] text-slate-600 select-none font-mono">
                    {msg.bytesCount}B
                  </span>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* 3. QUICK COMMANDS PILL BAR FOR STUDENTS */}
      <div className="bg-slate-900/60 border-t border-slate-800 px-3 py-1 flex items-center gap-1.5 overflow-x-auto shrink-0 scrollbar-none text-[10px]">
        <span className="text-slate-500 font-medium shrink-0">Quick Commands:</span>
        {[
          { label: '1 (LED ON)', cmd: '1', tip: 'Sends byte 1 to turn built-in LED or pin 13 HIGH' },
          { label: '0 (LED OFF)', cmd: '0', tip: 'Sends byte 0 to turn LED LOW' },
          { label: 'STATUS', cmd: 'STATUS', tip: 'Polls real-time telemetry from microcontroller' },
          { label: 'HELP', cmd: 'HELP', tip: 'Asks microcontroller for available serial commands' },
          { label: '90° (Servo)', cmd: '90', tip: 'Sends angle 90 for Serial.parseInt()' },
          { label: 'RESET', cmd: 'RESET', tip: 'Simulate soft-reset cycle' },
        ].map(item => (
          <button aria-label={item.tip}
            key={item.label}
            type="button"
            onClick={() => handleQuickCommand(item.cmd)}
            title={item.tip}
            className="px-2 py-0.5 rounded bg-slate-900 hover:bg-slate-800 border border-slate-800 hover:border-slate-700 text-slate-400 hover:text-sky-300 font-mono transition-colors shrink-0"
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* 4. BOTTOM INPUT BAR (Command Send Bar to Microcontroller) */}
      <div className="bg-slate-900 border-t border-slate-800 p-2.5 flex items-center gap-2 shrink-0">
        <div className="relative flex-1">
          <input aria-label={
              isSimulating 
                ? "Type message or command to send to Arduino (Serial.read())... [Enter to Send]" 
                : "Simulation is idle. Start simulation to transmit data to microcontroller."
            }
            ref={inputRef}
            type="text"
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={
              isSimulating 
                ? "Type message or command to send to Arduino (Serial.read())... [Enter to Send]" 
                : "Simulation is idle. Start simulation to transmit data to microcontroller."
            }
            disabled={!isSimulating}
            className={cn(
              "w-full bg-slate-950 border rounded-lg pl-3 pr-20 py-1.5 text-xs font-mono transition-all shadow-inner",
              isSimulating 
                ? "border-slate-700 text-white placeholder-slate-500 focus:outline-hidden focus:border-sky-500 focus:ring-1 focus:ring-sky-500/30"
                : "border-slate-800 text-slate-500 placeholder-slate-600 bg-slate-950/50 cursor-not-allowed"
            )}
          />

          {/* Line Ending Hint Inside Input */}
          <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[10px] font-mono text-slate-500 pointer-events-none select-none">
            {lineEnding === 'nl' ? '\\n' : lineEnding === 'both' ? '\\r\\n' : lineEnding === 'cr' ? '\\r' : 'raw'}
          </span>
        </div>

        {/* Send Button */}
        <button aria-label="Send command over UART TX line (Enter)"
          type="button"
          onClick={handleSend}
          disabled={!isSimulating || (!inputText.trim() && lineEnding === 'none')}
          className={cn(
            "flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold font-mono transition-all shadow-sm shrink-0",
            isSimulating && (inputText.trim() || lineEnding !== 'none')
              ? "bg-sky-600 hover:bg-sky-500 active:bg-sky-700 text-white cursor-pointer hover:scale-105 active:scale-95"
              : "bg-slate-800 text-slate-500 cursor-not-allowed"
          )}
          title="Send command over UART TX line (Enter)"
        >
          <Send className="w-3.5 h-3.5" />
          <span>Send</span>
        </button>
      </div>
    </div>
  );
};
