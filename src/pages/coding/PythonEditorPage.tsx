import React, { useEffect, useState } from 'react';
import { CodingSubNav } from '../../components/coding/CodingSubNav';
import { PythonIde } from '../../components/coding/PythonIde';
import { ExecutionStatusBanner } from '../../components/coding/ExecutionStatusBanner';
import { PYTHON_STARTER_TEMPLATES } from '../../lib/coding/constants';
import {
  executePythonCode,
  fetchCodingBackendStatus,
  type BackendCodingStatus,
} from '../../lib/coding/codingService';
import type { CodeExecutionResult } from '../../types/coding';

const STORAGE_KEY = 'sricore_python_playground_code';
const STDIN_STORAGE_KEY = 'sricore_python_playground_stdin';

export default function PythonEditorPage() {
  const [code, setCode] = useState<string>(() => {
    try {
      return localStorage.getItem(STORAGE_KEY) || PYTHON_STARTER_TEMPLATES[0].code;
    } catch {
      return PYTHON_STARTER_TEMPLATES[0].code;
    }
  });
  const [stdin, setStdin] = useState<string>(() => {
    try {
      return localStorage.getItem(STDIN_STORAGE_KEY) ?? PYTHON_STARTER_TEMPLATES[0].sampleInput ?? '';
    } catch {
      return '';
    }
  });
  const [isRunning, setIsRunning] = useState(false);
  const [result, setResult] = useState<(CodeExecutionResult & { error?: string; unconfigured?: boolean }) | null>(null);
  const [lastSavedText, setLastSavedText] = useState<string>('');
  const [backendStatus, setBackendStatus] = useState<BackendCodingStatus | null>(null);

  useEffect(() => {
    fetchCodingBackendStatus().then(setBackendStatus);
  }, []);

  const handleSave = () => {
    try {
      localStorage.setItem(STORAGE_KEY, code);
      localStorage.setItem(STDIN_STORAGE_KEY, stdin);
      setLastSavedText(`Saved at ${new Date().toLocaleTimeString()}`);
    } catch {
      // ignore storage errors
    }
  };

  const handleRun = async () => {
    handleSave();
    setIsRunning(true);
    try {
      const res = await executePythonCode({ code, stdin, timeLimitSeconds: 5, memoryLimitMb: 128 });
      setResult(res);
    } finally {
      setIsRunning(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col">
      <CodingSubNav />

      <div className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-4 flex-1 flex flex-col">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Python 3 Online Editor</h1>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Interactive Monaco IDE with templates, custom stdin, and sandboxed backend execution.
            </p>
          </div>
          <ExecutionStatusBanner status={backendStatus} compact />
        </div>

        <ExecutionStatusBanner status={backendStatus} />

        <div className="flex-1">
          <PythonIde
            value={code}
            onChange={setCode}
            starterCode={PYTHON_STARTER_TEMPLATES[0].code}
            stdin={stdin}
            onStdinChange={setStdin}
            executionResult={result}
            isRunning={isRunning}
            onRun={handleRun}
            onSave={handleSave}
            lastSavedText={lastSavedText}
            heightClass="min-h-[680px]"
          />
        </div>
      </div>
    </div>
  );
}
