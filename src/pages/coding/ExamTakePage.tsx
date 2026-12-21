import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  Clock,
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Send,
  ShieldAlert,
  ArrowLeft,
} from 'lucide-react';
import { CodingSubNav } from '../../components/coding/CodingSubNav';
import { PythonIde } from '../../components/coding/PythonIde';
import { ExecutionStatusBanner } from '../../components/coding/ExecutionStatusBanner';
import {
  autosaveAttemptAnswers,
  executePythonCode,
  fetchCodingBackendStatus,
  getAssessment,
  getQuestion,
  startAssessmentAttemptApi,
  submitAssessmentAttemptApi,
  type BackendCodingStatus,
} from '../../lib/coding/codingService';
import { getDifficultyBadge, isCodeQuestionType } from '../../lib/coding/constants';
import type {
  AssessmentAttempt,
  CodeExecutionResult,
  CodingAssessment,
  CodingQuestion,
} from '../../types/coding';

function formatCountdown(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export default function ExamTakePage() {
  const { examId } = useParams<{ examId: string }>();
  const navigate = useNavigate();

  const [assessment, setAssessment] = useState<CodingAssessment | null>(null);
  const [attempt, setAttempt] = useState<AssessmentAttempt | null>(null);
  const [questions, setQuestions] = useState<CodingQuestion[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState<AssessmentAttempt['answers']>({});
  const [loading, setLoading] = useState(true);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [remainingSeconds, setRemainingSeconds] = useState<number | null>(null);
  const [lastSavedText, setLastSavedText] = useState('');
  const [isRunning, setIsRunning] = useState(false);
  const [execResult, setExecResult] = useState<(CodeExecutionResult & { error?: string; unconfigured?: boolean }) | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submittedSummary, setSubmittedSummary] = useState<any | null>(null);
  const [backendStatus, setBackendStatus] = useState<BackendCodingStatus | null>(null);
  const autoSubmittedRef = useRef(false);

  useEffect(() => {
    fetchCodingBackendStatus().then(setBackendStatus);
    if (!examId) return;
    getAssessment(examId)
      .then((a) => {
        if (!a) setError('Assessment not found.');
        setAssessment(a);
      })
      .catch(() => setError('Unable to load assessment details.'))
      .finally(() => setLoading(false));
  }, [examId]);

  const loadQuestionsForOrder = async (order: string[]) => {
    const loaded: CodingQuestion[] = [];
    for (const qId of order) {
      const q = await getQuestion(qId);
      if (q) loaded.push(q);
    }
    setQuestions(loaded);
  };

  const handleStartExam = async () => {
    if (!examId) return;
    setStarting(true);
    setError(null);
    try {
      const { attempt: serverAttempt } = await startAssessmentAttemptApi(examId);
      setAttempt(serverAttempt);

      // Hydrate answers from server + localStorage disconnect recovery
      const localKey = `sricore_exam_draft_${serverAttempt.id}`;
      let localDraft: AssessmentAttempt['answers'] = {};
      try {
        const raw = localStorage.getItem(localKey);
        if (raw) localDraft = JSON.parse(raw);
      } catch {
        // ignore
      }
      const merged = { ...(serverAttempt.answers || {}), ...localDraft };
      setAnswers(merged);

      await loadQuestionsForOrder(serverAttempt.questionOrder || []);
      const expiresMs = typeof serverAttempt.expiresAt === 'number'
        ? serverAttempt.expiresAt
        : serverAttempt.expiresAt?.seconds
        ? serverAttempt.expiresAt.seconds * 1000
        : Date.now() + ((assessment?.durationMinutes || 30) * 60_000);
      setRemainingSeconds(Math.max(0, Math.floor((expiresMs - Date.now()) / 1000)));
    } catch (err: any) {
      setError(err?.message || 'Failed to start assessment.');
    } finally {
      setStarting(false);
    }
  };

  const handleSaveDraft = useCallback(
    async (draftAnswers: AssessmentAttempt['answers']) => {
      if (!attempt?.id) return;
      try {
        localStorage.setItem(`sricore_exam_draft_${attempt.id}`, JSON.stringify(draftAnswers));
      } catch {
        // ignore
      }
      try {
        await autosaveAttemptAnswers(attempt.id, draftAnswers);
        setLastSavedText(`Autosaved ${new Date().toLocaleTimeString()}`);
      } catch {
        setLastSavedText('Saved locally (reconnecting...)');
      }
    },
    [attempt?.id]
  );

  // Periodic autosave every 20 seconds while attempt active
  useEffect(() => {
    if (!attempt?.id || submittedSummary) return;
    const interval = setInterval(() => {
      handleSaveDraft(answers);
    }, 20_000);
    return () => clearInterval(interval);
  }, [attempt?.id, answers, handleSaveDraft, submittedSummary]);

  const handleFinalSubmit = useCallback(
    async (auto = false) => {
      if (!attempt?.id || isSubmitting || submittedSummary) return;
      if (!auto) {
        const ok = window.confirm(
          'Are you sure you want to submit this assessment? You will not be able to edit your answers after submission.'
        );
        if (!ok) return;
      }

      setIsSubmitting(true);
      setError(null);
      try {
        const res = await submitAssessmentAttemptApi(attempt.id, answers);
        try {
          localStorage.removeItem(`sricore_exam_draft_${attempt.id}`);
        } catch {
          // ignore
        }
        setSubmittedSummary(res);
      } catch (err: any) {
        setError(err?.message || 'Submission failed. Your draft is safely preserved.');
      } finally {
        setIsSubmitting(false);
      }
    },
    [attempt?.id, answers, isSubmitting, submittedSummary]
  );

  // Countdown timer synced to server expiresAt
  useEffect(() => {
    if (remainingSeconds === null || !attempt || submittedSummary) return;
    if (remainingSeconds <= 0) {
      if (!autoSubmittedRef.current) {
        autoSubmittedRef.current = true;
        handleFinalSubmit(true);
      }
      return;
    }
    const timer = setTimeout(() => setRemainingSeconds((prev) => (prev !== null ? prev - 1 : null)), 1000);
    return () => clearTimeout(timer);
  }, [remainingSeconds, attempt, submittedSummary, handleFinalSubmit]);

  const currentQuestion = questions[currentIndex];
  const currentAnswer = currentQuestion?.id ? answers[currentQuestion.id] : undefined;

  const updateCurrentAnswer = (patch: Partial<AssessmentAttempt['answers'][string]>) => {
    if (!currentQuestion?.id) return;
    setAnswers((prev) => ({
      ...prev,
      [currentQuestion.id!]: {
        questionId: currentQuestion.id!,
        ...prev[currentQuestion.id!],
        ...patch,
        lastSavedAt: new Date().toISOString(),
      },
    }));
  };

  const handleRunCurrentCode = async () => {
    if (!currentQuestion) return;
    const code = currentAnswer?.code ?? currentQuestion.starterCode ?? '';
    setIsRunning(true);
    try {
      const publicCases = currentQuestion.publicTestCases || [];
      const res = await executePythonCode({
        code,
        stdin: publicCases[0]?.input || '',
        timeLimitSeconds: currentQuestion.timeLimitSeconds || 3,
        memoryLimitMb: currentQuestion.memoryLimitMb || 128,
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

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950">
        <CodingSubNav />
        <div className="max-w-4xl mx-auto p-12 text-center text-slate-500">Loading assessment...</div>
      </div>
    );
  }

  // Submitted Confirmation View
  if (submittedSummary) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950">
        <CodingSubNav />
        <div className="max-w-2xl mx-auto px-4 py-16">
          <div className="rounded-2xl border border-emerald-200 dark:border-emerald-800 bg-white dark:bg-slate-900 p-8 text-center space-y-5 shadow-md">
            <div className="w-16 h-16 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 mx-auto flex items-center justify-center">
              <CheckCircle2 className="w-9 h-9" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Assessment Submitted</h1>
              <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">{submittedSummary.message}</p>
            </div>
            {submittedSummary.released && (
              <div className="grid grid-cols-3 gap-3 bg-slate-50 dark:bg-slate-800 rounded-xl p-4 text-sm">
                <div>
                  <p className="text-xs text-slate-500">Score</p>
                  <p className="font-extrabold text-lg text-slate-900 dark:text-white">
                    {submittedSummary.marksObtained} / {submittedSummary.totalMarks}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Percentage</p>
                  <p className="font-extrabold text-lg text-amber-600 dark:text-amber-400">
                    {Number(submittedSummary.percentage || 0).toFixed(1)}%
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Status</p>
                  <p className={`font-extrabold text-lg ${submittedSummary.passed ? 'text-emerald-600' : 'text-rose-600'}`}>
                    {submittedSummary.passed ? 'PASSED' : 'NOT PASSED'}
                  </p>
                </div>
              </div>
            )}
            <div className="flex flex-wrap justify-center gap-3 pt-2">
              {submittedSummary.released && submittedSummary.resultId && (
                <button
                  type="button"
                  onClick={() => navigate(`/coding-assessment/results/${submittedSummary.resultId}`)}
                  className="px-5 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm"
                >
                  View Detailed Report
                </button>
              )}
              <Link
                to="/coding-assessment/dashboard"
                className="px-5 py-2.5 rounded-lg bg-slate-900 text-white font-semibold text-sm hover:bg-slate-800"
              >
                Back to Dashboard
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Pre-start Instructions Screen
  if (!attempt) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950">
        <CodingSubNav />
        <div className="max-w-3xl mx-auto px-4 py-10 space-y-6">
          <Link to="/coding-assessment/exams" className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 dark:text-slate-400 hover:text-amber-600">
            <ArrowLeft className="w-4 h-4" /> Back to Assessments
          </Link>

          <ExecutionStatusBanner status={backendStatus} />

          {assessment ? (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 space-y-6 shadow-sm">
              <div className="space-y-2">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className={`text-[10px] font-bold uppercase px-2.5 py-0.5 rounded-full ${getDifficultyBadge(assessment.difficulty)}`}>
                    {assessment.difficulty}
                  </span>
                  <span className="text-xs font-semibold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                    {assessment.category.replace(/_/g, ' ')}
                  </span>
                </div>
                <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">{assessment.title}</h1>
                <p className="text-sm text-slate-600 dark:text-slate-400">{assessment.description}</p>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm">
                <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800">
                  <p className="text-xs text-slate-500">Duration</p>
                  <p className="font-bold text-slate-900 dark:text-white">{assessment.durationMinutes} min</p>
                </div>
                <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800">
                  <p className="text-xs text-slate-500">Questions</p>
                  <p className="font-bold text-slate-900 dark:text-white">{assessment.questions?.length || 0}</p>
                </div>
                <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800">
                  <p className="text-xs text-slate-500">Total Marks</p>
                  <p className="font-bold text-slate-900 dark:text-white">{assessment.totalMarks}</p>
                </div>
                <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800">
                  <p className="text-xs text-slate-500">Passing Marks</p>
                  <p className="font-bold text-slate-900 dark:text-white">{assessment.passingMarks}</p>
                </div>
              </div>

              <div className="rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 p-4 space-y-2">
                <h2 className="text-sm font-bold text-amber-900 dark:text-amber-300 flex items-center gap-1.5">
                  <ShieldAlert className="w-4 h-4" /> Assessment Instructions
                </h2>
                <p className="text-xs text-slate-700 dark:text-slate-300 whitespace-pre-wrap leading-relaxed">
                  {assessment.instructions ||
                    '• Timer starts immediately upon clicking Start and is tracked by the server.\n• Answers are autosaved periodically and preserved on temporary disconnect.\n• Hidden test cases are executed only on the trusted backend during evaluation.\n• Your assessment will auto-submit when the timer reaches 00:00.'}
                </p>
              </div>

              {error && (
                <div className="p-3.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200 text-sm flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={handleStartExam}
                  disabled={starting}
                  className="px-6 py-3 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm transition-colors disabled:opacity-50"
                >
                  {starting ? 'Starting Assessment...' : 'Start Assessment Now'}
                </button>
              </div>
            </div>
          ) : (
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-6 text-rose-800 text-sm">
              {error || 'Assessment not found.'}
            </div>
          )}
        </div>
      </div>
    );
  }

  // Active Exam Interface
  const isLowTime = remainingSeconds !== null && remainingSeconds <= 300;
  const isCriticalTime = remainingSeconds !== null && remainingSeconds <= 60;

  return (
    <div className="min-h-screen bg-slate-100 dark:bg-slate-950 flex flex-col">
      {/* Top Exam Bar */}
      <header className="sticky top-0 z-30 bg-slate-950 text-white border-b-2 border-amber-500 px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-8 h-8 rounded-md bg-amber-500 text-slate-950 font-black text-xs flex items-center justify-center shrink-0">
            PY
          </div>
          <div className="min-w-0">
            <h1 className="text-sm font-bold truncate">{assessment?.title}</h1>
            <p className="text-[11px] text-slate-400">
              Question {currentIndex + 1} of {questions.length} {lastSavedText ? `• ${lastSavedText}` : ''}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {remainingSeconds !== null && (
            <div
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-mono text-sm font-bold border ${
                isCriticalTime
                  ? 'bg-rose-600/20 border-rose-500 text-rose-300 animate-pulse'
                  : isLowTime
                  ? 'bg-amber-500/20 border-amber-400 text-amber-300'
                  : 'bg-slate-800 border-slate-700 text-white'
              }`}
            >
              <Clock className="w-4 h-4" />
              {formatCountdown(remainingSeconds)}
            </div>
          )}

          <button
            type="button"
            onClick={() => handleFinalSubmit(false)}
            disabled={isSubmitting}
            className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs transition-colors disabled:opacity-50"
          >
            <Send className="w-3.5 h-3.5" />
            {isSubmitting ? 'Submitting...' : 'Submit Exam'}
          </button>
        </div>
      </header>

      {isLowTime && (
        <div className="bg-amber-500 text-slate-950 text-xs font-bold text-center py-1.5 px-4">
          {isCriticalTime
            ? 'Warning: Less than 1 minute remaining! Your exam will submit automatically at 00:00.'
            : 'Warning: Less than 5 minutes remaining. Review your answers and submit before time expires.'}
        </div>
      )}

      {error && (
        <div className="max-w-7xl w-full mx-auto px-4 pt-3">
          <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200 text-xs">
            {error}
          </div>
        </div>
      )}

      {/* Question Navigator Strip */}
      <div className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 py-2 flex items-center justify-between gap-2 overflow-x-auto">
        <div className="flex items-center gap-1.5">
          {questions.map((q, idx) => {
            const ans = q.id ? answers[q.id] : undefined;
            const answered = Boolean(ans?.code?.trim() || ans?.selectedOptionId || ans?.predictedOutput?.trim());
            const active = idx === currentIndex;
            return (
              <button
                key={q.id || idx}
                type="button"
                onClick={() => {
                  setCurrentIndex(idx);
                  setExecResult(null);
                }}
                className={`w-8 h-8 rounded-md text-xs font-bold border transition-colors ${
                  active
                    ? 'bg-slate-900 text-amber-400 border-slate-900 dark:bg-amber-500 dark:text-slate-950'
                    : answered
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800'
                    : 'bg-slate-50 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700'
                }`}
              >
                {idx + 1}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            disabled={currentIndex === 0}
            onClick={() => {
              setCurrentIndex((i) => Math.max(0, i - 1));
              setExecResult(null);
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold border border-slate-200 dark:border-slate-700 disabled:opacity-40"
          >
            <ChevronLeft className="w-3.5 h-3.5" /> Prev
          </button>
          <button
            type="button"
            disabled={currentIndex >= questions.length - 1}
            onClick={() => {
              setCurrentIndex((i) => Math.min(questions.length - 1, i + 1));
              setExecResult(null);
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold border border-slate-200 dark:border-slate-700 disabled:opacity-40"
          >
            Next <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Main Question Workspace */}
      <div className="flex-1 p-3 sm:p-4 max-w-[1600px] w-full mx-auto">
        {currentQuestion ? (
          isCodeQuestionType(currentQuestion.type) ? (
            <PythonIde
              value={currentAnswer?.code ?? currentQuestion.starterCode ?? ''}
              onChange={(val) => updateCurrentAnswer({ code: val })}
              starterCode={currentQuestion.starterCode || ''}
              testCases={currentQuestion.publicTestCases || []}
              executionResult={execResult}
              isRunning={isRunning}
              onRun={handleRunCurrentCode}
              onSave={() => handleSaveDraft(answers)}
              lastSavedText={lastSavedText}
              heightClass="min-h-[68vh]"
              headerLeft={
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-sm font-bold truncate">{currentQuestion.title}</span>
                  <span className="text-[10px] px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 font-semibold">
                    {assessment?.questions.find((qr) => qr.questionId === currentQuestion.id)?.marks ?? currentQuestion.marks} Marks
                  </span>
                </div>
              }
              leftPanel={
                <div className="p-5 space-y-4 text-sm">
                  <div className="flex flex-wrap gap-2">
                    <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${getDifficultyBadge(currentQuestion.difficulty)}`}>
                      {currentQuestion.difficulty}
                    </span>
                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                      {currentQuestion.topic}
                    </span>
                  </div>
                  <h2 className="text-lg font-bold text-slate-900 dark:text-white">{currentQuestion.title}</h2>
                  <p className="whitespace-pre-wrap text-slate-700 dark:text-slate-300 leading-relaxed">
                    {currentQuestion.description}
                  </p>
                  {currentQuestion.inputFormat && (
                    <div>
                      <h3 className="text-xs font-bold uppercase text-slate-500 mb-1">Input Format</h3>
                      <p className="text-slate-700 dark:text-slate-300 whitespace-pre-wrap">{currentQuestion.inputFormat}</p>
                    </div>
                  )}
                  {currentQuestion.outputFormat && (
                    <div>
                      <h3 className="text-xs font-bold uppercase text-slate-500 mb-1">Output Format</h3>
                      <p className="text-slate-700 dark:text-slate-300 whitespace-pre-wrap">{currentQuestion.outputFormat}</p>
                    </div>
                  )}
                  {currentQuestion.constraints && (
                    <div>
                      <h3 className="text-xs font-bold uppercase text-slate-500 mb-1">Constraints</h3>
                      <pre className="p-2.5 rounded bg-slate-100 dark:bg-slate-800 font-mono text-xs whitespace-pre-wrap">
                        {currentQuestion.constraints}
                      </pre>
                    </div>
                  )}
                  {currentQuestion.publicTestCases?.length > 0 && (
                    <div className="space-y-2">
                      <h3 className="text-xs font-bold uppercase text-slate-500">Sample Test Cases</h3>
                      {currentQuestion.publicTestCases.map((tc, i) => (
                        <div key={tc.id || i} className="rounded-lg border border-slate-200 dark:border-slate-700 p-2.5 text-xs font-mono bg-slate-50 dark:bg-slate-800/50 space-y-1">
                          <div><span className="font-sans text-slate-500">In:</span> {tc.input || '(none)'}</div>
                          <div><span className="font-sans text-slate-500">Out:</span> {tc.expectedOutput}</div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              }
            />
          ) : (
            <div className="max-w-3xl mx-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5 shadow-sm">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${getDifficultyBadge(currentQuestion.difficulty)}`}>
                    {currentQuestion.difficulty}
                  </span>
                  <span className="text-xs px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 capitalize">
                    {currentQuestion.type.replace(/_/g, ' ')}
                  </span>
                </div>
                <span className="text-xs font-bold text-amber-600 dark:text-amber-400">
                  {assessment?.questions.find((qr) => qr.questionId === currentQuestion.id)?.marks ?? currentQuestion.marks} Marks
                </span>
              </div>

              <h2 className="text-xl font-bold text-slate-900 dark:text-white">{currentQuestion.title}</h2>
              <p className="text-sm text-slate-700 dark:text-slate-300 whitespace-pre-wrap">{currentQuestion.description}</p>

              {currentQuestion.codeSnippet && (
                <pre className="p-4 rounded-xl bg-slate-950 text-slate-100 font-mono text-sm overflow-x-auto border border-slate-800">
                  {currentQuestion.codeSnippet}
                </pre>
              )}

              {currentQuestion.type === 'predict_output' ? (
                <div className="space-y-2">
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-500">
                    Your Predicted Output
                  </label>
                  <textarea
                    value={currentAnswer?.predictedOutput || ''}
                    onChange={(e) => updateCurrentAnswer({ predictedOutput: e.target.value })}
                    rows={4}
                    placeholder="Type the exact output produced by the Python snippet..."
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 p-3 font-mono text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </div>
              ) : (
                <div className="space-y-2.5">
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-500">
                    Select Your Answer
                  </label>
                  {(currentQuestion.options || []).map((opt) => {
                    const selected = currentAnswer?.selectedOptionId === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => updateCurrentAnswer({ selectedOptionId: opt.id })}
                        className={`w-full text-left p-3.5 rounded-lg border text-sm transition-colors flex items-center gap-3 ${
                          selected
                            ? 'border-amber-500 bg-amber-50 dark:bg-amber-950/40 text-slate-900 dark:text-white font-semibold'
                            : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        <span
                          className={`w-4 h-4 rounded-full border-2 shrink-0 ${
                            selected ? 'border-amber-500 bg-amber-500' : 'border-slate-400'
                          }`}
                        />
                        <span className="whitespace-pre-wrap">{opt.text}</span>
                      </button>
                    );
                  })}
                </div>
              )}

              <div className="flex justify-end pt-2">
                <button
                  type="button"
                  onClick={() => handleSaveDraft(answers)}
                  className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  Save Answer
                </button>
              </div>
            </div>
          )
        ) : (
          <div className="p-12 text-center text-slate-500">No questions configured for this assessment.</div>
        )}
      </div>
    </div>
  );
}
