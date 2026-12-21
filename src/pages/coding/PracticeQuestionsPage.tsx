import React, { useEffect, useMemo, useState } from 'react';
import { Search, ArrowLeft, BookOpen, CheckCircle2, Code2 } from 'lucide-react';
import { CodingSubNav } from '../../components/coding/CodingSubNav';
import { PythonIde } from '../../components/coding/PythonIde';
import { ExecutionStatusBanner } from '../../components/coding/ExecutionStatusBanner';
import {
  executePythonCode,
  fetchCodingBackendStatus,
  listQuestions,
  type BackendCodingStatus,
} from '../../lib/coding/codingService';
import {
  DIFFICULTY_LEVELS,
  PYTHON_TOPICS,
  QUESTION_TYPES,
  getDifficultyBadge,
  isCodeQuestionType,
} from '../../lib/coding/constants';
import type { CodeExecutionResult, CodingQuestion } from '../../types/coding';

export default function PracticeQuestionsPage() {
  const [questions, setQuestions] = useState<CodingQuestion[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [difficulty, setDifficulty] = useState('all');
  const [topic, setTopic] = useState('all');
  const [qType, setQType] = useState('all');
  const [activeQuestion, setActiveQuestion] = useState<CodingQuestion | null>(null);
  const [code, setCode] = useState('');
  const [stdin, setStdin] = useState('');
  const [execResult, setExecResult] = useState<(CodeExecutionResult & { error?: string; unconfigured?: boolean }) | null>(null);
  const [isRunning, setIsRunning] = useState(false);
  const [backendStatus, setBackendStatus] = useState<BackendCodingStatus | null>(null);

  useEffect(() => {
    fetchCodingBackendStatus().then(setBackendStatus);
    listQuestions({ onlyPublished: true, onlyPractice: true })
      .then(setQuestions)
      .catch((err) => console.error('Failed to load practice questions:', err))
      .finally(() => setLoading(false));
  }, []);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return questions.filter((q) => {
      if (difficulty !== 'all' && q.difficulty !== difficulty) return false;
      if (topic !== 'all' && q.topic !== topic) return false;
      if (qType !== 'all' && q.type !== qType) return false;
      if (term) {
        const hay = `${q.title} ${q.description} ${q.topic} ${q.category}`.toLowerCase();
        if (!hay.includes(term)) return false;
      }
      return true;
    });
  }, [questions, search, difficulty, topic, qType]);

  const openQuestion = (q: CodingQuestion) => {
    setActiveQuestion(q);
    setCode(q.starterCode || q.codeSnippet || '# Write your Python 3 solution here\n');
    setStdin(q.publicTestCases?.[0]?.input || q.sampleInputs?.[0] || '');
    setExecResult(null);
  };

  const handleRun = async () => {
    if (!activeQuestion) return;
    setIsRunning(true);
    try {
      const publicCases = activeQuestion.publicTestCases || [];
      const res = await executePythonCode({
        code,
        stdin,
        timeLimitSeconds: activeQuestion.timeLimitSeconds || 3,
        memoryLimitMb: activeQuestion.memoryLimitMb || 128,
        ...(publicCases.length > 0
          ? {
              testCases: publicCases.map((tc, i) => ({
                id: tc.id || `sample-${i}`,
                input: tc.input,
                expectedOutput: tc.expectedOutput,
              })),
            }
          : {}),
      });
      setExecResult(res);
    } finally {
      setIsRunning(false);
    }
  };

  if (activeQuestion) {
    const isCode = isCodeQuestionType(activeQuestion.type);
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col">
        <CodingSubNav />
        <div className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-4 space-y-3 flex-1 flex flex-col">
          <button
            type="button"
            onClick={() => setActiveQuestion(null)}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 dark:text-slate-400 hover:text-amber-600 dark:hover:text-amber-400 w-fit"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Practice Bank
          </button>

          <ExecutionStatusBanner status={backendStatus} />

          <PythonIde
            value={code}
            onChange={setCode}
            starterCode={activeQuestion.starterCode || activeQuestion.codeSnippet || ''}
            stdin={stdin}
            onStdinChange={setStdin}
            testCases={isCode ? activeQuestion.publicTestCases || [] : []}
            executionResult={execResult}
            isRunning={isRunning}
            onRun={handleRun}
            headerLeft={
              <div className="flex items-center gap-2 min-w-0">
                <span className="font-bold text-sm truncate">{activeQuestion.title}</span>
                <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${getDifficultyBadge(activeQuestion.difficulty)}`}>
                  {activeQuestion.difficulty}
                </span>
              </div>
            }
            leftPanel={
              <div className="p-5 space-y-5 text-sm">
                <div>
                  <div className="flex flex-wrap items-center gap-2 mb-2">
                    <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                      {activeQuestion.topic}
                    </span>
                    <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300">
                      {activeQuestion.marks} Marks
                    </span>
                  </div>
                  <h2 className="text-xl font-bold text-slate-900 dark:text-white">{activeQuestion.title}</h2>
                </div>

                <div className="text-slate-700 dark:text-slate-300 whitespace-pre-wrap leading-relaxed">
                  {activeQuestion.description}
                </div>

                {activeQuestion.codeSnippet && (
                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5">Given Code</h3>
                    <pre className="p-3 rounded-lg bg-slate-900 text-slate-100 text-xs font-mono overflow-x-auto">
                      {activeQuestion.codeSnippet}
                    </pre>
                  </div>
                )}

                {activeQuestion.inputFormat && (
                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-1">Input Format</h3>
                    <p className="text-slate-700 dark:text-slate-300 whitespace-pre-wrap">{activeQuestion.inputFormat}</p>
                  </div>
                )}

                {activeQuestion.outputFormat && (
                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-1">Output Format</h3>
                    <p className="text-slate-700 dark:text-slate-300 whitespace-pre-wrap">{activeQuestion.outputFormat}</p>
                  </div>
                )}

                {activeQuestion.constraints && (
                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-1">Constraints</h3>
                    <pre className="p-2.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-mono whitespace-pre-wrap text-slate-800 dark:text-slate-200">
                      {activeQuestion.constraints}
                    </pre>
                  </div>
                )}

                {activeQuestion.publicTestCases && activeQuestion.publicTestCases.length > 0 && (
                  <div className="space-y-2">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">Examples</h3>
                    {activeQuestion.publicTestCases.map((tc, idx) => (
                      <div key={tc.id || idx} className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 p-3 space-y-1.5">
                        <p className="text-xs font-bold text-slate-700 dark:text-slate-200">Example {idx + 1}</p>
                        <div className="font-mono text-xs">
                          <span className="font-sans text-slate-500">Input:</span>
                          <pre className="bg-white dark:bg-slate-900 rounded p-1.5 mt-0.5 border border-slate-200 dark:border-slate-700 whitespace-pre-wrap">{tc.input || '(none)'}</pre>
                        </div>
                        <div className="font-mono text-xs">
                          <span className="font-sans text-slate-500">Output:</span>
                          <pre className="bg-white dark:bg-slate-900 rounded p-1.5 mt-0.5 border border-slate-200 dark:border-slate-700 whitespace-pre-wrap">{tc.expectedOutput}</pre>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex items-center gap-4 text-xs text-slate-500">
                  <span>Time Limit: {activeQuestion.timeLimitSeconds}s</span>
                  <span>Memory Limit: {activeQuestion.memoryLimitMb} MB</span>
                </div>
              </div>
            }
          />
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950">
      <CodingSubNav />
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Python Practice Question Bank</h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Browse published programming challenges and run solutions against public sample test cases.
          </p>
        </div>

        {/* Filters */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search questions..."
              className="w-full h-10 pl-9 pr-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
          </div>
          <select
            value={difficulty}
            onChange={(e) => setDifficulty(e.target.value)}
            className="h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
          >
            <option value="all">All Difficulties</option>
            {DIFFICULTY_LEVELS.map((d) => (
              <option key={d.value} value={d.value}>{d.label}</option>
            ))}
          </select>
          <select
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            className="h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
          >
            <option value="all">All Topics</option>
            {PYTHON_TOPICS.map((t) => (
              <option key={t} value={t}>{t}</option>
            ))}
          </select>
          <select
            value={qType}
            onChange={(e) => setQType(e.target.value)}
            className="h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
          >
            <option value="all">All Question Types</option>
            {QUESTION_TYPES.map((t) => (
              <option key={t.value} value={t.value}>{t.label}</option>
            ))}
          </select>
        </div>

        {/* Questions List */}
        {loading ? (
          <div className="space-y-3">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="h-24 rounded-xl bg-slate-200 dark:bg-slate-800 animate-pulse" />
            ))}
          </div>
        ) : filtered.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filtered.map((q) => (
              <div
                key={q.id}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col justify-between gap-4 hover:border-amber-500 transition-colors"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${getDifficultyBadge(q.difficulty)}`}>
                      {q.difficulty}
                    </span>
                    <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                      {q.marks} Marks
                    </span>
                  </div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">{q.title}</h3>
                  <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2">{q.description}</p>
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    <span className="text-[11px] px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                      {q.topic}
                    </span>
                    <span className="text-[11px] px-2 py-0.5 rounded bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 capitalize">
                      {q.type.replace(/_/g, ' ')}
                    </span>
                  </div>
                </div>
                <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-slate-800">
                  <span className="text-[11px] text-slate-500 inline-flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                    {q.publicTestCases?.length || 0} sample cases
                  </span>
                  <button
                    type="button"
                    onClick={() => openQuestion(q)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-slate-900 hover:bg-amber-500 hover:text-slate-950 text-white text-xs font-bold transition-colors"
                  >
                    <Code2 className="w-3.5 h-3.5" />
                    Solve
                  </button>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-12 text-center">
            <BookOpen className="w-10 h-10 text-slate-300 dark:text-slate-600 mx-auto mb-3" />
            <h3 className="font-bold text-slate-900 dark:text-white">No practice questions found</h3>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
              Evaluators and admins can publish Python practice questions from the Question Bank Management console.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
