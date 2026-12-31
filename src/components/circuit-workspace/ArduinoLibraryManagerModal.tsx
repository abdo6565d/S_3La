import React, { useState, useMemo, useRef, useEffect } from 'react';
import { 
  BookOpen, Download, Search, Copy, Check, FileCode, Code, 
  ExternalLink, Layers, X, Cpu, PackageCheck, Sparkles, Filter
} from 'lucide-react';
import { 
  ARDUINO_LIBRARIES_CATALOG, 
  ArduinoLibrary, 
  downloadSingleLibraryZip, 
  downloadAllLibrariesBundleZip 
} from '../../lib/arduinoLibraryCatalog';
import { cn } from '../../lib/utils';

interface ArduinoLibraryManagerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onInsertInclude?: (includeCode: string) => void;
}

export const ArduinoLibraryManagerModal: React.FC<ArduinoLibraryManagerModalProps> = ({
  isOpen,
  onClose,
  onInsertInclude
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [selectedLibraryId, setSelectedLibraryId] = useState<string>('onewire');
  const [selectedFileIndex, setSelectedFileIndex] = useState<number>(0);
  const [copiedInclude, setCopiedInclude] = useState(false);
  const [copiedFile, setCopiedFile] = useState(false);
  const lineNumbersRef = useRef<HTMLDivElement | null>(null);
  const codePreviewRef = useRef<HTMLPreElement | null>(null);
  useEffect(() => {
    if (lineNumbersRef.current) lineNumbersRef.current.scrollTop = 0;
    if (codePreviewRef.current) codePreviewRef.current.scrollTop = 0;
  }, [selectedLibraryId, selectedFileIndex]);
  const [isDownloadingAll, setIsDownloadingAll] = useState(false);
  const [downloadingLibId, setDownloadingLibId] = useState<string | null>(null);

  const categories = ['All', 'Sensors', 'Actuators', 'Displays', 'Communication'];

  const filteredLibraries = useMemo(() => {
    return ARDUINO_LIBRARIES_CATALOG.filter(lib => {
      const matchesCategory = selectedCategory === 'All' || lib.category === selectedCategory;
      const q = searchQuery.toLowerCase().trim();
      const matchesSearch = !q || 
        lib.name.toLowerCase().includes(q) ||
        lib.description.toLowerCase().includes(q) ||
        lib.matchedComponents.some(c => c.toLowerCase().includes(q)) ||
        lib.author.toLowerCase().includes(q);
      return matchesCategory && matchesSearch;
    });
  }, [selectedCategory, searchQuery]);

  const selectedLibrary = useMemo(() => {
    return filteredLibraries.find(l => l.id === selectedLibraryId) || filteredLibraries[0] || ARDUINO_LIBRARIES_CATALOG[0];
  }, [filteredLibraries, selectedLibraryId]);

  const activeFile = selectedLibrary?.files[selectedFileIndex] || selectedLibrary?.files[0];

  if (!isOpen) return null;

  const handleCopyInclude = () => {
    if (!selectedLibrary) return;
    navigator.clipboard.writeText(selectedLibrary.includeDirective);
    setCopiedInclude(true);
    setTimeout(() => setCopiedInclude(false), 2000);
  };

  const handleCopyFileContent = () => {
    if (!activeFile) return;
    navigator.clipboard.writeText(activeFile.content);
    setCopiedFile(true);
    setTimeout(() => setCopiedFile(false), 2000);
  };

  const handleDownloadSingle = async (lib: ArduinoLibrary) => {
    try {
      setDownloadingLibId(lib.id);
      await downloadSingleLibraryZip(lib);
    } finally {
      setDownloadingLibId(null);
    }
  };

  const handleDownloadAllBundle = async () => {
    try {
      setIsDownloadingAll(true);
      await downloadAllLibrariesBundleZip();
    } finally {
      setIsDownloadingAll(false);
    }
  };

  return (
    <div role="dialog" aria-modal="true" aria-label="Arduino library manager" className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-3 md:p-6 animate-in fade-in duration-200">
      <div 
        className="bg-slate-900 border border-slate-700/80 rounded-2xl w-full max-w-5xl h-[88vh] max-h-[820px] flex flex-col shadow-2xl overflow-hidden select-none"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Header Bar */}
        <div className="px-5 py-4 border-b border-slate-800 bg-slate-950/70 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-purple-500/10 border border-purple-500/30 flex items-center justify-center text-purple-400">
              <BookOpen className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold text-white tracking-tight">Arduino Library Manager</h2>
                <span className="text-[11px] font-mono text-purple-400 bg-purple-500/10 px-2 py-0.5 rounded-full border border-purple-500/20">
                  {ARDUINO_LIBRARIES_CATALOG.length} Verified Libraries
                </span>
              </div>
              <p className="text-xs text-slate-400">
                Official headers, drivers, and examples for all STEAM Lab sensors, actuators, and displays.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <button aria-label="Download all libraries in a structured zip for Arduino IDE"
              onClick={handleDownloadAllBundle}
              disabled={isDownloadingAll}
              className="flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs shadow-md shadow-emerald-500/20 transition-all cursor-pointer active:scale-95 disabled:opacity-50"
              title="Download all libraries in a structured zip for Arduino IDE"
            >
              <Download className={cn("w-3.5 h-3.5", isDownloadingAll && "animate-bounce")} />
              <span>{isDownloadingAll ? "Packing ZIP..." : "Download All Libraries (.zip)"}</span>
            </button>

            <button aria-label="Close Modal"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
              title="Close Modal"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Sub-header Filter & Search Bar */}
        <div className="px-5 py-2.5 bg-slate-900/90 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3 shrink-0">
          {/* Category Tabs */}
          <div className="flex items-center gap-1 bg-slate-950 p-1 rounded-xl border border-slate-800 text-xs">
            {categories.map(cat => (
              <button
                key={cat}
                onClick={() => setSelectedCategory(cat)}
                className={cn(
                  "px-3 py-1 rounded-lg font-medium transition-all cursor-pointer",
                  selectedCategory === cat
                    ? "bg-slate-800 text-sky-400 shadow-sm"
                    : "text-slate-400 hover:text-slate-200"
                )}
              >
                {cat}
              </button>
            ))}
          </div>

          {/* Search Box */}
          <div className="relative min-w-[240px] max-w-xs flex-1">
            <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input aria-label="Search library, chip, or sensor..."
              type="text"
              placeholder="Search library, chip, or sensor..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-8 pr-3 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-purple-500 transition-colors"
            />
          </div>
        </div>

        {/* Modal Main Body (Split View) */}
        <div className="flex-1 flex overflow-hidden">
          {/* Left Column: Library List */}
          <div className="w-80 md:w-96 border-r border-slate-800 bg-slate-950/40 flex flex-col shrink-0 overflow-y-auto p-3 space-y-2">
            {filteredLibraries.length === 0 ? (
              <div className="text-center py-12 text-slate-500 text-xs">
                No matching libraries found.
              </div>
            ) : (
              filteredLibraries.map(lib => {
                const isSelected = selectedLibrary?.id === lib.id;
                return (
                  <div
                    key={lib.id}
                    onClick={() => {
                      setSelectedLibraryId(lib.id);
                      setSelectedFileIndex(0);
                    }}
                    className={cn(
                      "p-3 rounded-xl border text-left transition-all cursor-pointer flex flex-col gap-1.5",
                      isSelected
                        ? "bg-slate-800/90 border-purple-500/50 shadow-md"
                        : "bg-slate-900/60 border-slate-800/80 hover:bg-slate-800/40 hover:border-slate-700"
                    )}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <div className="flex items-center gap-1.5">
                        <FileCode className={cn("w-4 h-4", isSelected ? "text-purple-400" : "text-slate-500")} />
                        <span className="font-bold text-xs text-white truncate">{lib.name}</span>
                      </div>
                      <span className="text-[10px] font-mono text-slate-400 bg-slate-950 px-1.5 py-0.5 rounded border border-slate-800">
                        v{lib.version}
                      </span>
                    </div>

                    <p className="text-[11px] text-slate-400 line-clamp-2 leading-relaxed">
                      {lib.description}
                    </p>

                    <div className="flex items-center justify-between pt-1 border-t border-slate-800/60 text-[10px]">
                      <span className="text-purple-400 font-semibold">{lib.category}</span>
                      <button aria-label={`Download ${lib.name}.zip`}
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDownloadSingle(lib);
                        }}
                        disabled={downloadingLibId === lib.id}
                        className="flex items-center gap-1 text-slate-300 hover:text-emerald-400 font-medium cursor-pointer"
                        title={`Download ${lib.name}.zip`}
                      >
                        <Download className="w-3 h-3" />
                        <span>{downloadingLibId === lib.id ? "Saving..." : "ZIP"}</span>
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Right Column: Library Inspector & Code Viewer */}
          {selectedLibrary ? (
            <div className="flex-1 flex flex-col bg-slate-950 min-w-0 overflow-hidden">
              {/* Library Meta Header */}
              <div className="p-4 border-b border-slate-800 bg-slate-900/50 flex flex-wrap items-center justify-between gap-3 shrink-0">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <h3 className="text-base font-bold text-white">{selectedLibrary.name}</h3>
                    <span className="text-xs font-mono text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-2 py-0.5 rounded-full">
                      v{selectedLibrary.version}
                    </span>
                    <span className="text-xs text-slate-400">by {selectedLibrary.author}</span>
                  </div>
                  <p className="text-xs text-slate-300 max-w-2xl leading-relaxed">
                    {selectedLibrary.description}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button aria-label="Copy #include directive"
                    onClick={handleCopyInclude}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-semibold transition-all cursor-pointer"
                    title="Copy #include directive"
                  >
                    {copiedInclude ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedInclude ? "Copied!" : "Copy #include"}</span>
                  </button>

                  {onInsertInclude && (
                    <button aria-label="Insert into code editor sketch"
                      onClick={() => onInsertInclude(selectedLibrary.includeDirective)}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-sky-500/10 hover:bg-sky-500/20 text-sky-400 border border-sky-500/30 text-xs font-semibold transition-all cursor-pointer"
                      title="Insert into code editor sketch"
                    >
                      <Code className="w-3.5 h-3.5" />
                      <span>Insert in Sketch</span>
                    </button>
                  )}

                  <button
                    onClick={() => handleDownloadSingle(selectedLibrary)}
                    disabled={downloadingLibId === selectedLibrary.id}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-bold text-xs shadow-md transition-all cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download ZIP</span>
                  </button>
                </div>
              </div>

              {/* File Tabs */}
              <div className="px-4 border-b border-slate-800 bg-slate-900/30 flex items-center justify-between shrink-0">
                <div className="flex items-center gap-1 overflow-x-auto py-1">
                  {selectedLibrary.files.map((file, idx) => (
                    <button
                      key={file.filename}
                      onClick={() => setSelectedFileIndex(idx)}
                      className={cn(
                        "px-3 py-1.5 rounded-lg text-xs font-mono font-medium flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap",
                        selectedFileIndex === idx
                          ? "bg-slate-800 text-sky-400 border border-slate-700 shadow-xs"
                          : "text-slate-400 hover:text-slate-200 hover:bg-slate-800/40"
                      )}
                    >
                      <FileCode className="w-3 h-3 text-slate-500" />
                      <span>{file.filename}</span>
                    </button>
                  ))}
                </div>

                <button aria-label="Copy current file contents"
                  onClick={handleCopyFileContent}
                  className="flex items-center gap-1 text-[11px] text-slate-400 hover:text-white px-2 py-1 rounded hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
                  title="Copy current file contents"
                >
                  {copiedFile ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                  <span>{copiedFile ? "Copied" : "Copy Source"}</span>
                </button>
              </div>

              {/* Code Preview Content Area */}
              <div className="flex-1 overflow-hidden relative flex font-mono text-[11px]">
                {/* Line Numbers */}
                <div ref={lineNumbersRef} aria-hidden="true" className="w-10 bg-slate-950 border-r border-slate-800/80 text-right pr-2 py-3 text-slate-600 select-none overflow-hidden shrink-0 leading-5">
                  {activeFile?.content.split('\n').map((_, i) => (
                    <div key={i} className="h-5 leading-5">{i + 1}</div>
                  ))}
                </div>

                {/* Preformatted Code */}
                <pre ref={codePreviewRef} onScroll={(e) => {
                    if (lineNumbersRef.current) lineNumbersRef.current.scrollTop = e.currentTarget.scrollTop;
                  }} className="flex-1 min-w-0 p-3 text-slate-200 overflow-auto whitespace-pre leading-5 selection:bg-purple-500/30">
                  <code>{activeFile?.content}</code>
                </pre>
              </div>
            </div>
          ) : (
            <div className="flex-1 flex items-center justify-center text-slate-500 text-xs">
              Select a library from the catalog to inspect.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
