import React, { useEffect, useRef, useState } from 'react';
import Editor, { OnMount } from '@monaco-editor/react';
import {
  Play,
  RotateCcw,
  Save,
  Copy,
  Check,
  Maximize2,
  Minimize2,
  Terminal,
  CheckCircle2,
  XCircle,
  Clock,
  Cpu,
  AlertTriangle,
  Wand2,
  FileCode2,
  Send,
  ClipboardPaste,
} from 'lucide-react';
import { cn } from '../../utils/cn';
import { useTheme } from '../../contexts/ThemeContext';
import {
  MONACO_EDITOR_THEMES,
  PYTHON_STARTER_TEMPLATES,
  getExecutionStatusBadge,
} from '../../lib/coding/constants';
import type { CodeExecutionResult, ExecutionStatus, TestCase } from '../../types/coding';

export interface PythonIdeProps {
  value: string;
  onChange: (value: string) => void;
  starterCode?: string;
  stdin?: string;
  onStdinChange?: (val: string) => void;
  testCases?: TestCase[];
  executionResult?: (CodeExecutionResult & { error?: string; unconfigured?: boolean }) | null;
  isRunning?: boolean;
  onRun?: () => void;
  onSave?: () => void;
  onSubmit?: () => void;
  submitLabel?: string;
  isSubmitting?: boolean;
  showTemplates?: boolean;
  leftPanel?: React.ReactNode;
  headerLeft?: React.ReactNode;
  headerRight?: React.ReactNode;
  readOnly?: boolean;
  heightClass?: string;
  lastSavedText?: string;
}

export function PythonIde({
  value,
  onChange,
  starterCode,
  stdin = '',
  onStdinChange,
  testCases = [],
  executionResult,
  isRunning = false,
  onRun,
  onSave,
  onSubmit,
  submitLabel = 'Submit',
  isSubmitting = false,
  showTemplates = true,
  leftPanel,
  headerLeft,
  headerRight,
  readOnly = false,
  heightClass = 'min-h-[620px]',
  lastSavedText,
}: PythonIdeProps) {
  const { isDark } = useTheme();
  const [editorTheme, setEditorTheme] = useState<string>(isDark ? 'vs-dark' : 'vs');
  const [fontSize, setFontSize] = useState<number>(14);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [bottomTab, setBottomTab] = useState<'output' | 'stdin' | 'tests'>(
    testCases.length > 0 ? 'tests' : 'output'
  );
  const [localStdin, setLocalStdin] = useState(stdin);
  const editorRef = useRef<any>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setEditorTheme(isDark ? 'vs-dark' : 'vs');
  }, [isDark]);

  useEffect(() => {
    setLocalStdin(stdin);
  }, [stdin]);

  useEffect(() => {
    if (executionResult) {
      if (executionResult.testResults && executionResult.testResults.length > 0) {
        setBottomTab('tests');
      } else {
        setBottomTab('output');
      }
    }
  }, [executionResult]);

  const handleMount: OnMount = (editor, monaco) => {
    editorRef.current = editor;

    // Register Ctrl/Cmd + Enter to Run
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter, () => {
      if (onRun && !isRunning) onRun();
    });

    // Register Ctrl/Cmd + S to Save
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyS, () => {
      if (onSave) onSave();
    });
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // fallback ignored
    }
  };

  const handlePaste = async () => {
    if (readOnly) return;
    try {
      const text = await navigator.clipboard.readText();
      if (!text) return;
      const editor = editorRef.current;
      if (editor) {
        const selection = editor.getSelection();
        editor.executeEdits('paste', [{ range: selection, text, forceMoveMarkers: true }]);
        editor.focus();
      } else {
        onChange(value + text);
      }
    } catch {
      // browser denied clipboard read
    }
  };

  const handleReset = () => {
    if (readOnly) return;
    if (window.confirm('Reset editor code to the starter template? Unsaved changes will be replaced.')) {
      onChange(starterCode ?? PYTHON_STARTER_TEMPLATES[0].code);
    }
  };

  const handleFormat = () => {
    if (readOnly) return;
    // Normalize tabs -> 4 spaces, strip trailing whitespace, ensure final newline
    const formatted =
      value
        .replace(/\r\n/g, '\n')
        .split('\n')
        .map((line) => line.replace(/\t/g, '    ').replace(/[ \t]+$/g, ''))
        .join('\n')
        .trimEnd() + '\n';
    onChange(formatted);
    editorRef.current?.getAction?.('editor.action.formatDocument')?.run?.();
  };

  const handleApplyTemplate = (templateId: string) => {
    const tpl = PYTHON_STARTER_TEMPLATES.find((t) => t.id === templateId);
    if (!tpl) return;
    if (value.trim() && value !== tpl.code) {
      if (!window.confirm(`Replace current code with "${tpl.name}" template?`)) return;
    }
    onChange(tpl.code);
    if (tpl.sampleInput !== undefined) {
      setLocalStdin(tpl.sampleInput);
      onStdinChange?.(tpl.sampleInput);
    }
  };

  const toggleFullscreen = () => {
    setIsFullscreen((prev) => !prev);
  };

  const effectiveStdin = onStdinChange ? stdin : localStdin;
  const setEffectiveStdin = (val: string) => {
    setLocalStdin(val);
    onStdinChange?.(val);
  };

  const execStatus: ExecutionStatus | undefined = executionResult?.status;

  return (
    <div
      ref={containerRef}
      className={cn(
        'flex flex-col rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 overflow-hidden shadow-sm',
        isFullscreen ? 'fixed inset-0 z-50 rounded-none border-0 h-screen w-screen' : heightClass
      )}
    >
      {/* TOP BAR */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-slate-900 text-white border-b border-slate-800">
        <div className="flex items-center gap-2 min-w-0">
          {headerLeft || (
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-md bg-amber-500 text-slate-950 flex items-center justify-center font-bold text-xs">
                PY
              </div>
              <span className="text-sm font-semibold truncate">Python 3 IDE</span>
            </div>
          )}
          {lastSavedText && (
            <span className="hidden sm:inline-flex items-center text-[11px] text-slate-400 ml-2">
              {lastSavedText}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {headerRight}

          {onSave && !readOnly && (
            <button
              type="button"
              onClick={onSave}
              title="Save code (Ctrl+S)"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md bg-slate-800 hover:bg-slate-700 text-slate-200 transition-colors"
            >
              <Save className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Save</span>
            </button>
          )}

          {onRun && (
            <button
              type="button"
              onClick={onRun}
              disabled={isRunning || readOnly}
              title="Run Python code (Ctrl+Enter)"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-md bg-amber-500 hover:bg-amber-400 text-slate-950 transition-colors disabled:opacity-50"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              {isRunning ? 'Running...' : 'Run Code'}
            </button>
          )}

          {onSubmit && (
            <button
              type="button"
              onClick={onSubmit}
              disabled={isSubmitting}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-md bg-emerald-500 hover:bg-emerald-400 text-slate-950 transition-colors disabled:opacity-50"
            >
              <Send className="w-3.5 h-3.5" />
              {isSubmitting ? 'Submitting...' : submitLabel}
            </button>
          )}

          <button
            type="button"
            onClick={toggleFullscreen}
            title={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen Editor'}
            className="p-1.5 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-200 transition-colors"
          >
            {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {/* MAIN SPLIT AREA */}
      <div className={cn('flex-1 flex flex-col lg:flex-row min-h-0 overflow-hidden')}>
        {/* Optional LEFT Panel (Problem Statement) */}
        {leftPanel && (
          <div className="lg:w-[40%] xl:w-[38%] border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-slate-800 overflow-y-auto bg-white dark:bg-slate-900 max-h-[320px] lg:max-h-none">
            {leftPanel}
          </div>
        )}

        {/* CENTER + BOTTOM (Editor + Console) */}
        <div className="flex-1 flex flex-col min-w-0 min-h-0">
          {/* Editor Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 bg-slate-100 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 text-xs">
            <div className="flex items-center gap-2 flex-wrap">
              {showTemplates && !readOnly && (
                <div className="flex items-center gap-1">
                  <FileCode2 className="w-3.5 h-3.5 text-slate-500" />
                  <select
                    defaultValue=""
                    onChange={(e) => {
                      if (e.target.value) handleApplyTemplate(e.target.value);
                      e.target.value = '';
                    }}
                    className="rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-1 text-xs text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-amber-500"
                  >
                    <option value="" disabled>
                      Starter template...
                    </option>
                    {PYTHON_STARTER_TEMPLATES.map((tpl) => (
                      <option key={tpl.id} value={tpl.id}>
                        {tpl.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <select
                value={editorTheme}
                onChange={(e) => setEditorTheme(e.target.value)}
                aria-label="Editor theme"
                className="rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-1 text-xs text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-amber-500"
              >
                {MONACO_EDITOR_THEMES.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.label}
                  </option>
                ))}
              </select>

              <select
                value={fontSize}
                onChange={(e) => setFontSize(Number(e.target.value))}
                aria-label="Font size"
                className="rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-1.5 py-1 text-xs text-slate-700 dark:text-slate-200"
              >
                {[12, 13, 14, 15, 16, 18].map((sz) => (
                  <option key={sz} value={sz}>
                    {sz}px
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-1">
              {!readOnly && (
                <button
                  type="button"
                  onClick={handleFormat}
                  title="Format indentation & whitespace"
                  className="inline-flex items-center gap-1 px-2 py-1 rounded hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300"
                >
                  <Wand2 className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Format</span>
                </button>
              )}
              <button
                type="button"
                onClick={handleCopy}
                title="Copy code"
                className="inline-flex items-center gap-1 px-2 py-1 rounded hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                <span className="hidden sm:inline">{copied ? 'Copied' : 'Copy'}</span>
              </button>
              {!readOnly && (
                <button
                  type="button"
                  onClick={handlePaste}
                  title="Paste from clipboard"
                  className="inline-flex items-center gap-1 px-2 py-1 rounded hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300"
                >
                  <ClipboardPaste className="w-3.5 h-3.5" />
                  <span className="hidden md:inline">Paste</span>
                </button>
              )}
              {!readOnly && (
                <button
                  type="button"
                  onClick={handleReset}
                  title="Reset to starter code"
                  className="inline-flex items-center gap-1 px-2 py-1 rounded hover:bg-rose-100 dark:hover:bg-rose-950/50 text-slate-600 dark:text-slate-300 hover:text-rose-600"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Reset</span>
                </button>
              )}
            </div>
          </div>

          {/* Monaco Editor Canvas */}
          <div className={cn('relative flex-1 min-h-[280px]', isFullscreen ? 'min-h-[45vh]' : 'h-[360px]')}>
            <Editor
              height="100%"
              language="python"
              theme={editorTheme}
              value={value}
              onChange={(val) => onChange(val ?? '')}
              onMount={handleMount}
              options={{
                fontSize,
                readOnly,
                minimap: { enabled: false },
                automaticLayout: true,
                scrollBeyondLastLine: false,
                wordWrap: 'on',
                tabSize: 4,
                insertSpaces: true,
                autoIndent: 'full',
                formatOnPaste: true,
                lineNumbers: 'on',
                roundedSelection: true,
                bracketPairColorization: { enabled: true },
                suggestOnTriggerCharacters: true,
                quickSuggestions: true,
                padding: { top: 12, bottom: 12 },
              }}
              loading={
                <div className="flex h-full items-center justify-center bg-slate-900 text-slate-400 text-sm">
                  Loading Monaco Python Editor...
                </div>
              }
            />
          </div>

          {/* BOTTOM PANEL (Output / Stdin / Test Cases) */}
          <div className="border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 flex flex-col max-h-[280px] min-h-[175px]">
            <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setBottomTab('output')}
                  className={cn(
                    'inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md transition-colors',
                    bottomTab === 'output'
                      ? 'bg-slate-900 text-white dark:bg-amber-500 dark:text-slate-950'
                      : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                  )}
                >
                  <Terminal className="w-3.5 h-3.5" />
                  Output
                </button>
                <button
                  type="button"
                  onClick={() => setBottomTab('stdin')}
                  className={cn(
                    'px-2.5 py-1 text-xs font-medium rounded-md transition-colors',
                    bottomTab === 'stdin'
                      ? 'bg-slate-900 text-white dark:bg-amber-500 dark:text-slate-950'
                      : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                  )}
                >
                  Standard Input
                </button>
                {testCases.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setBottomTab('tests')}
                    className={cn(
                      'px-2.5 py-1 text-xs font-medium rounded-md transition-colors',
                      bottomTab === 'tests'
                        ? 'bg-slate-900 text-white dark:bg-amber-500 dark:text-slate-950'
                        : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                    )}
                  >
                    Sample Cases ({testCases.length})
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2 text-[11px]">
                {execStatus && (
                  <span className={cn('px-2 py-0.5 rounded-full font-semibold border', getExecutionStatusBadge(execStatus))}>
                    {execStatus}
                  </span>
                )}
                {executionResult?.executionTimeMs !== undefined && (
                  <span className="inline-flex items-center gap-1 text-slate-500 dark:text-slate-400">
                    <Clock className="w-3 h-3" />
                    {executionResult.executionTimeMs} ms
                  </span>
                )}
                {executionResult?.memoryKb !== undefined && (
                  <span className="inline-flex items-center gap-1 text-slate-500 dark:text-slate-400">
                    <Cpu className="w-3 h-3" />
                    {(executionResult.memoryKb / 1024).toFixed(1)} MB
                  </span>
                )}
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-3 font-mono text-xs">
              {bottomTab === 'stdin' && (
                <textarea
                  value={effectiveStdin}
                  onChange={(e) => setEffectiveStdin(e.target.value)}
                  placeholder="Enter custom standard input (stdin) passed to your Python script..."
                  className="w-full h-28 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-2.5 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500 resize-none"
                />
              )}

              {bottomTab === 'output' && (
                <div className="space-y-2">
                  {isRunning ? (
                    <div className="text-amber-600 dark:text-amber-400 animate-pulse">
                      Executing Python 3 code in secure sandbox...
                    </div>
                  ) : !executionResult ? (
                    <div className="text-slate-500 dark:text-slate-400">
                      Click <span className="font-semibold text-amber-600 dark:text-amber-400">Run Code</span> (or press Ctrl+Enter) to execute your program.
                    </div>
                  ) : (
                    <>
                      {executionResult.unconfigured && (
                        <div className="flex items-start gap-2 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 p-2.5 text-amber-900 dark:text-amber-200 font-sans">
                          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                          <div>
                            <p className="font-semibold text-xs">Execution Engine Not Configured</p>
                            <p className="text-xs mt-0.5">{executionResult.stderr}</p>
                          </div>
                        </div>
                      )}
                      {executionResult.stdout && (
                        <div>
                          <div className="text-[10px] uppercase tracking-wider text-slate-400 font-sans font-semibold mb-1">
                            Stdout
                          </div>
                          <pre className="whitespace-pre-wrap rounded-md bg-slate-900 text-emerald-300 p-2.5 border border-slate-800">
                            {executionResult.stdout}
                          </pre>
                        </div>
                      )}
                      {(executionResult.stderr || executionResult.compileOutput) && !executionResult.unconfigured && (
                        <div>
                          <div className="text-[10px] uppercase tracking-wider text-rose-500 font-sans font-semibold mb-1">
                            Error / Stderr
                          </div>
                          <pre className="whitespace-pre-wrap rounded-md bg-rose-950/90 text-rose-200 p-2.5 border border-rose-800">
                            {executionResult.compileOutput || executionResult.stderr}
                          </pre>
                        </div>
                      )}
                      {!executionResult.stdout && !executionResult.stderr && !executionResult.compileOutput && (
                        <div className="text-slate-500">(Program produced no output)</div>
                      )}
                    </>
                  )}
                </div>
              )}

              {bottomTab === 'tests' && (
                <div className="space-y-2 font-sans">
                  {executionResult?.testResults && executionResult.testResults.length > 0 ? (
                    executionResult.testResults.map((tr, idx) => (
                      <div
                        key={tr.id || idx}
                        className={cn(
                          'rounded-lg border p-2.5 text-xs',
                          tr.passed
                            ? 'border-emerald-200 dark:border-emerald-800 bg-emerald-50/60 dark:bg-emerald-950/30'
                            : 'border-rose-200 dark:border-rose-800 bg-rose-50/60 dark:bg-rose-950/30'
                        )}
                      >
                        <div className="flex items-center justify-between mb-1.5">
                          <span className="font-semibold flex items-center gap-1.5 text-slate-900 dark:text-white">
                            {tr.passed ? (
                              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                            ) : (
                              <XCircle className="w-4 h-4 text-rose-600" />
                            )}
                            Sample Test Case #{idx + 1}
                          </span>
                          <span className={cn('px-2 py-0.5 rounded-full text-[10px] font-semibold border', getExecutionStatusBadge(tr.status))}>
                            {tr.status}
                          </span>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-2 font-mono text-[11px]">
                          <div>
                            <div className="text-slate-500 font-sans text-[10px] uppercase">Input</div>
                            <pre className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded p-1.5 whitespace-pre-wrap">{tr.input || '(empty)'}</pre>
                          </div>
                          <div>
                            <div className="text-slate-500 font-sans text-[10px] uppercase">Expected</div>
                            <pre className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded p-1.5 whitespace-pre-wrap">{tr.expectedOutput}</pre>
                          </div>
                          <div>
                            <div className="text-slate-500 font-sans text-[10px] uppercase">Your Output</div>
                            <pre className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded p-1.5 whitespace-pre-wrap">
                              {tr.stderr ? tr.stderr : tr.actualOutput || '(empty)'}
                            </pre>
                          </div>
                        </div>
                      </div>
                    ))
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                      {testCases.map((tc, idx) => (
                        <div
                          key={tc.id || idx}
                          className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2.5"
                        >
                          <div className="font-semibold text-slate-800 dark:text-slate-100 mb-1">
                            Sample Case #{idx + 1}
                          </div>
                          <div className="font-mono text-[11px] space-y-1">
                            <div>
                              <span className="text-slate-500 font-sans">Input: </span>
                              <span className="text-slate-900 dark:text-slate-200 whitespace-pre-wrap">{tc.input || '(none)'}</span>
                            </div>
                            <div>
                              <span className="text-slate-500 font-sans">Expected: </span>
                              <span className="text-emerald-700 dark:text-emerald-400 whitespace-pre-wrap">{tc.expectedOutput}</span>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Shortcut hint bar */}
      <div className="hidden sm:flex items-center justify-between px-3 py-1 bg-slate-100 dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 text-[10px] text-slate-500">
        <span>Shortcuts: <kbd className="px-1 py-0.5 rounded bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700">Ctrl+Enter</kbd> Run &nbsp;|&nbsp; <kbd className="px-1 py-0.5 rounded bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700">Ctrl+S</kbd> Save</span>
        <span>Language: Python 3 &bull; Sandboxed Backend Execution</span>
      </div>
    </div>
  );
}
