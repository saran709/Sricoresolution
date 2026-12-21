import React, { useEffect, useMemo, useState } from 'react';
import { Plus, Pencil, Trash2, Search, Lock, X, Save } from 'lucide-react';
import { useAuth } from '../../../contexts/AuthContext';
import {
  deleteQuestionWithSecret,
  getQuestionSecret,
  listQuestions,
  saveQuestionWithSecret,
} from '../../../lib/coding/codingService';
import {
  DIFFICULTY_LEVELS,
  PYTHON_TOPICS,
  QUESTION_TYPES,
  getDifficultyBadge,
  isCodeQuestionType,
} from '../../../lib/coding/constants';
import type {
  CodingQuestion,
  DifficultyLevel,
  QuestionOption,
  QuestionType,
  TestCase,
} from '../../../types/coding';

const emptyOption = (id: string): QuestionOption => ({ id, text: '' });
const emptyTestCase = (hidden: boolean): TestCase => ({
  id: `${hidden ? 'priv' : 'pub'}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
  input: '',
  expectedOutput: '',
  isHidden: hidden,
});

export default function QuestionBankManager() {
  const { userProfile, currentUser } = useAuth();
  const [questions, setQuestions] = useState<CodingQuestion[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filterType, setFilterType] = useState('all');
  const [filterDiff, setFilterDiff] = useState('all');
  const [showEditor, setShowEditor] = useState(false);
  const [editingId, setEditingId] = useState<string | undefined>(undefined);
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');

  // Form state
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [type, setType] = useState<QuestionType>('programming');
  const [difficulty, setDifficulty] = useState<DifficultyLevel>('beginner');
  const [category, setCategory] = useState('Python Core');
  const [topic, setTopic] = useState<string>(PYTHON_TOPICS[0]);
  const [marks, setMarks] = useState(10);
  const [timeLimitSeconds, setTimeLimitSeconds] = useState(3);
  const [memoryLimitMb, setMemoryLimitMb] = useState(128);
  const [codeSnippet, setCodeSnippet] = useState('');
  const [starterCode, setStarterCode] = useState('import sys\n\ndef solve():\n    data = sys.stdin.read().strip()\n    # Write your solution here\n\nif __name__ == "__main__":\n    solve()\n');
  const [inputFormat, setInputFormat] = useState('');
  const [outputFormat, setOutputFormat] = useState('');
  const [constraints, setConstraints] = useState('');
  const [publicTestCases, setPublicTestCases] = useState<TestCase[]>([emptyTestCase(false)]);
  const [privateTestCases, setPrivateTestCases] = useState<TestCase[]>([emptyTestCase(true)]);
  const [options, setOptions] = useState<QuestionOption[]>([
    emptyOption('A'),
    emptyOption('B'),
    emptyOption('C'),
    emptyOption('D'),
  ]);
  const [correctOptionId, setCorrectOptionId] = useState('A');
  const [expectedOutput, setExpectedOutput] = useState('');
  const [referenceSolution, setReferenceSolution] = useState('');
  const [explanation, setExplanation] = useState('');
  const [isPublished, setIsPublished] = useState(true);
  const [isPracticeAllowed, setIsPracticeAllowed] = useState(true);

  const loadQuestions = async () => {
    setLoading(true);
    try {
      setQuestions(await listQuestions());
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadQuestions();
  }, []);

  const resetForm = () => {
    setEditingId(undefined);
    setTitle('');
    setDescription('');
    setType('programming');
    setDifficulty('beginner');
    setCategory('Python Core');
    setTopic(PYTHON_TOPICS[0]);
    setMarks(10);
    setTimeLimitSeconds(3);
    setMemoryLimitMb(128);
    setCodeSnippet('');
    setStarterCode('import sys\n\ndef solve():\n    data = sys.stdin.read().strip()\n    # Write your solution here\n\nif __name__ == "__main__":\n    solve()\n');
    setInputFormat('');
    setOutputFormat('');
    setConstraints('');
    setPublicTestCases([emptyTestCase(false)]);
    setPrivateTestCases([emptyTestCase(true)]);
    setOptions([emptyOption('A'), emptyOption('B'), emptyOption('C'), emptyOption('D')]);
    setCorrectOptionId('A');
    setExpectedOutput('');
    setReferenceSolution('');
    setExplanation('');
    setIsPublished(true);
    setIsPracticeAllowed(true);
    setStatusMsg('');
  };

  const openCreate = () => {
    resetForm();
    setShowEditor(true);
  };

  const openEdit = async (q: CodingQuestion) => {
    resetForm();
    setEditingId(q.id);
    setTitle(q.title);
    setDescription(q.description);
    setType(q.type);
    setDifficulty(q.difficulty);
    setCategory(q.category || 'Python Core');
    setTopic(q.topic || PYTHON_TOPICS[0]);
    setMarks(q.marks || 10);
    setTimeLimitSeconds(q.timeLimitSeconds || 3);
    setMemoryLimitMb(q.memoryLimitMb || 128);
    setCodeSnippet(q.codeSnippet || '');
    setStarterCode(q.starterCode || '');
    setInputFormat(q.inputFormat || '');
    setOutputFormat(q.outputFormat || '');
    setConstraints(q.constraints || '');
    setPublicTestCases(q.publicTestCases?.length ? q.publicTestCases : [emptyTestCase(false)]);
    setOptions(q.options?.length ? q.options : [emptyOption('A'), emptyOption('B'), emptyOption('C'), emptyOption('D')]);
    setIsPublished(q.isPublished);
    setIsPracticeAllowed(q.isPracticeAllowed);

    if (q.id) {
      const secret = await getQuestionSecret(q.id).catch(() => null);
      if (secret) {
        setPrivateTestCases(secret.privateTestCases?.length ? secret.privateTestCases : [emptyTestCase(true)]);
        setCorrectOptionId(secret.correctOptionId || 'A');
        setExpectedOutput(secret.expectedOutput || '');
        setReferenceSolution(secret.referenceSolution || '');
        setExplanation(secret.explanation || '');
      }
    }
    setShowEditor(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !description.trim()) {
      setStatusMsg('Title and description are required.');
      return;
    }

    setSaving(true);
    setStatusMsg('');
    try {
      const uid = userProfile?.uid || currentUser?.uid || '';
      const isCode = isCodeQuestionType(type);

      await saveQuestionWithSecret(
        {
          title: title.trim(),
          description: description.trim(),
          type,
          difficulty,
          category: category.trim(),
          topic,
          marks: Number(marks) || 10,
          timeLimitSeconds: Number(timeLimitSeconds) || 3,
          memoryLimitMb: Number(memoryLimitMb) || 128,
          codeSnippet,
          starterCode: isCode ? starterCode : '',
          inputFormat: isCode ? inputFormat : '',
          outputFormat: isCode ? outputFormat : '',
          constraints: isCode ? constraints : '',
          publicTestCases: isCode ? publicTestCases.filter((tc) => tc.expectedOutput.trim() || tc.input.trim()) : [],
          options: type === 'mcq' || type === 'find_error' ? options.filter((o) => o.text.trim()) : [],
          isPublished,
          isPracticeAllowed,
          createdBy: uid,
        },
        {
          privateTestCases: isCode ? privateTestCases.filter((tc) => tc.expectedOutput.trim() || tc.input.trim()) : [],
          correctOptionId: type === 'mcq' || type === 'find_error' ? correctOptionId : '',
          expectedOutput: type === 'predict_output' ? expectedOutput : '',
          referenceSolution,
          explanation,
        },
        uid,
        editingId,
        userProfile?.email,
        userProfile?.role
      );

      setShowEditor(false);
      await loadQuestions();
    } catch (err: any) {
      setStatusMsg(err?.message || 'Failed to save question.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (q: CodingQuestion) => {
    if (!q.id || !window.confirm(`Delete question "${q.title}" and its private test cases?`)) return;
    await deleteQuestionWithSecret(
      q.id,
      q.title,
      userProfile?.uid || currentUser?.uid || '',
      userProfile?.email,
      userProfile?.role
    );
    await loadQuestions();
  };

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return questions.filter((q) => {
      if (filterType !== 'all' && q.type !== filterType) return false;
      if (filterDiff !== 'all' && q.difficulty !== filterDiff) return false;
      if (term && !`${q.title} ${q.topic} ${q.category}`.toLowerCase().includes(term)) return false;
      return true;
    });
  }, [questions, search, filterType, filterDiff]);

  const isCode = isCodeQuestionType(type);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Question Bank Management</h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Hidden test cases, answer keys, and reference solutions are stored separately in evaluator-only storage.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm"
        >
          <Plus className="w-4 h-4" /> New Question
        </button>
      </div>

      {/* Filters */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 md:grid-cols-3 gap-3">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by title, topic, or category..."
            className="w-full h-10 pl-9 pr-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
          />
        </div>
        <select
          value={filterType}
          onChange={(e) => setFilterType(e.target.value)}
          className="h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
        >
          <option value="all">All Types</option>
          {QUESTION_TYPES.map((t) => (
            <option key={t.value} value={t.value}>{t.label}</option>
          ))}
        </select>
        <select
          value={filterDiff}
          onChange={(e) => setFilterDiff(e.target.value)}
          className="h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
        >
          <option value="all">All Difficulties</option>
          {DIFFICULTY_LEVELS.map((d) => (
            <option key={d.value} value={d.value}>{d.label}</option>
          ))}
        </select>
      </div>

      {/* Table */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="bg-slate-50 dark:bg-slate-800/70 text-xs uppercase text-slate-500 border-b border-slate-200 dark:border-slate-800">
            <tr>
              <th className="px-4 py-3">Question</th>
              <th className="px-4 py-3">Type</th>
              <th className="px-4 py-3">Difficulty</th>
              <th className="px-4 py-3">Topic</th>
              <th className="px-4 py-3">Marks</th>
              <th className="px-4 py-3">Visibility</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {loading ? (
              <tr><td colSpan={7} className="p-8 text-center text-slate-500">Loading questions...</td></tr>
            ) : filtered.length === 0 ? (
              <tr><td colSpan={7} className="p-8 text-center text-slate-500">No questions yet. Click "New Question" to create one.</td></tr>
            ) : (
              filtered.map((q) => (
                <tr key={q.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                  <td className="px-4 py-3 font-semibold text-slate-900 dark:text-white">{q.title}</td>
                  <td className="px-4 py-3 capitalize text-xs">{q.type.replace(/_/g, ' ')}</td>
                  <td className="px-4 py-3">
                    <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${getDifficultyBadge(q.difficulty)}`}>
                      {q.difficulty}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-400">{q.topic}</td>
                  <td className="px-4 py-3 font-mono font-bold">{q.marks}</td>
                  <td className="px-4 py-3 text-xs">
                    {q.isPublished ? (
                      <span className="text-emerald-600 font-semibold">Published</span>
                    ) : (
                      <span className="text-slate-500">Draft</span>
                    )}
                    {q.isPracticeAllowed && <span className="ml-1.5 text-amber-600">(Practice)</span>}
                  </td>
                  <td className="px-4 py-3 text-right space-x-1 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => openEdit(q)}
                      className="p-1.5 rounded hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(q)}
                      className="p-1.5 rounded hover:bg-rose-100 dark:hover:bg-rose-950/60 text-rose-600"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Editor Modal */}
      {showEditor && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={handleSave}
            className="w-full max-w-4xl max-h-[92vh] overflow-y-auto rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl p-6 space-y-5"
          >
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <h2 className="text-xl font-bold text-slate-900 dark:text-white">
                {editingId ? 'Edit Question' : 'Create New Question'}
              </h2>
              <button type="button" onClick={() => setShowEditor(false)} className="p-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800">
                <X className="w-5 h-5" />
              </button>
            </div>

            {statusMsg && (
              <div className="p-3 rounded-lg bg-rose-50 text-rose-700 text-xs font-semibold">{statusMsg}</div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
              <label className="md:col-span-2 space-y-1">
                <span className="font-semibold">Title *</span>
                <input
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
              </label>

              <label className="space-y-1">
                <span className="font-semibold">Question Type</span>
                <select
                  value={type}
                  onChange={(e) => setType(e.target.value as QuestionType)}
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                >
                  {QUESTION_TYPES.map((t) => (
                    <option key={t.value} value={t.value}>{t.label}</option>
                  ))}
                </select>
              </label>

              <label className="space-y-1">
                <span className="font-semibold">Difficulty</span>
                <select
                  value={difficulty}
                  onChange={(e) => setDifficulty(e.target.value as DifficultyLevel)}
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                >
                  {DIFFICULTY_LEVELS.map((d) => (
                    <option key={d.value} value={d.value}>{d.label}</option>
                  ))}
                </select>
              </label>

              <label className="space-y-1">
                <span className="font-semibold">Topic</span>
                <select
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                >
                  {PYTHON_TOPICS.map((t) => (
                    <option key={t} value={t}>{t}</option>
                  ))}
                </select>
              </label>

              <div className="grid grid-cols-3 gap-2">
                <label className="space-y-1">
                  <span className="font-semibold text-xs">Marks</span>
                  <input type="number" min={1} value={marks} onChange={(e) => setMarks(Number(e.target.value))} className="w-full h-10 px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800" />
                </label>
                <label className="space-y-1">
                  <span className="font-semibold text-xs">Time (s)</span>
                  <input type="number" min={1} max={10} value={timeLimitSeconds} onChange={(e) => setTimeLimitSeconds(Number(e.target.value))} className="w-full h-10 px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800" />
                </label>
                <label className="space-y-1">
                  <span className="font-semibold text-xs">Mem (MB)</span>
                  <input type="number" min={32} max={512} value={memoryLimitMb} onChange={(e) => setMemoryLimitMb(Number(e.target.value))} className="w-full h-10 px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800" />
                </label>
              </div>

              <label className="md:col-span-2 space-y-1">
                <span className="font-semibold">Description *</span>
                <textarea
                  required
                  rows={4}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full p-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
              </label>

              {(type === 'predict_output' || type === 'find_error' || isCode) && (
                <label className="md:col-span-2 space-y-1">
                  <span className="font-semibold">
                    {isCode ? 'Starter Code (Python 3)' : 'Code Snippet (Shown to Student)'}
                  </span>
                  <textarea
                    rows={5}
                    value={isCode ? starterCode : codeSnippet}
                    onChange={(e) => (isCode ? setStarterCode(e.target.value) : setCodeSnippet(e.target.value))}
                    className="w-full p-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-950 text-emerald-300 font-mono text-xs"
                  />
                </label>
              )}

              {isCode && (
                <>
                  <label className="space-y-1">
                    <span className="font-semibold">Input Format</span>
                    <textarea rows={2} value={inputFormat} onChange={(e) => setInputFormat(e.target.value)} className="w-full p-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800" />
                  </label>
                  <label className="space-y-1">
                    <span className="font-semibold">Output Format</span>
                    <textarea rows={2} value={outputFormat} onChange={(e) => setOutputFormat(e.target.value)} className="w-full p-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800" />
                  </label>
                  <label className="md:col-span-2 space-y-1">
                    <span className="font-semibold">Constraints</span>
                    <textarea rows={2} value={constraints} onChange={(e) => setConstraints(e.target.value)} className="w-full p-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-xs" />
                  </label>

                  {/* Public Test Cases */}
                  <div className="md:col-span-2 space-y-2 border-t border-slate-200 dark:border-slate-800 pt-4">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-800 dark:text-slate-100">Public Sample Test Cases</span>
                      <button type="button" onClick={() => setPublicTestCases([...publicTestCases, emptyTestCase(false)])} className="text-xs font-bold text-amber-600">+ Add Sample</button>
                    </div>
                    {publicTestCases.map((tc, i) => (
                      <div key={tc.id} className="grid grid-cols-1 sm:grid-cols-2 gap-2 p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700">
                        <textarea placeholder={`Sample #${i + 1} Input`} rows={2} value={tc.input} onChange={(e) => setPublicTestCases(publicTestCases.map((x, j) => (j === i ? { ...x, input: e.target.value } : x)))} className="p-2 rounded border border-slate-300 dark:border-slate-700 font-mono text-xs bg-white dark:bg-slate-900" />
                        <textarea placeholder={`Sample #${i + 1} Expected Output`} rows={2} value={tc.expectedOutput} onChange={(e) => setPublicTestCases(publicTestCases.map((x, j) => (j === i ? { ...x, expectedOutput: e.target.value } : x)))} className="p-2 rounded border border-slate-300 dark:border-slate-700 font-mono text-xs bg-white dark:bg-slate-900" />
                      </div>
                    ))}
                  </div>

                  {/* Private / Hidden Test Cases */}
                  <div className="md:col-span-2 space-y-2 border-t border-amber-300 dark:border-amber-800 pt-4">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-amber-700 dark:text-amber-400 inline-flex items-center gap-1.5">
                        <Lock className="w-4 h-4" /> Hidden Private Test Cases (Evaluator-Only)
                      </span>
                      <button type="button" onClick={() => setPrivateTestCases([...privateTestCases, emptyTestCase(true)])} className="text-xs font-bold text-amber-600">+ Add Hidden Case</button>
                    </div>
                    {privateTestCases.map((tc, i) => (
                      <div key={tc.id} className="grid grid-cols-1 sm:grid-cols-2 gap-2 p-2.5 rounded-lg bg-amber-50/60 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800">
                        <textarea placeholder={`Hidden #${i + 1} Input`} rows={2} value={tc.input} onChange={(e) => setPrivateTestCases(privateTestCases.map((x, j) => (j === i ? { ...x, input: e.target.value } : x)))} className="p-2 rounded border border-amber-300 dark:border-amber-800 font-mono text-xs bg-white dark:bg-slate-900" />
                        <textarea placeholder={`Hidden #${i + 1} Expected Output`} rows={2} value={tc.expectedOutput} onChange={(e) => setPrivateTestCases(privateTestCases.map((x, j) => (j === i ? { ...x, expectedOutput: e.target.value } : x)))} className="p-2 rounded border border-amber-300 dark:border-amber-800 font-mono text-xs bg-white dark:bg-slate-900" />
                      </div>
                    ))}
                  </div>
                </>
              )}

              {(type === 'mcq' || type === 'find_error') && (
                <div className="md:col-span-2 space-y-2 border-t border-slate-200 dark:border-slate-800 pt-4">
                  <span className="font-bold">Answer Options (Select the Correct Key — stored privately)</span>
                  {options.map((opt, idx) => (
                    <div key={opt.id} className="flex items-center gap-2">
                      <input
                        type="radio"
                        name="correctOptionId"
                        checked={correctOptionId === opt.id}
                        onChange={() => setCorrectOptionId(opt.id)}
                      />
                      <span className="font-bold w-6">{opt.id}.</span>
                      <input
                        value={opt.text}
                        onChange={(e) => setOptions(options.map((o, j) => (j === idx ? { ...o, text: e.target.value } : o)))}
                        placeholder={`Option ${opt.id}`}
                        className="flex-1 h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                      />
                    </div>
                  ))}
                </div>
              )}

              {type === 'predict_output' && (
                <label className="md:col-span-2 space-y-1">
                  <span className="font-bold text-amber-700 dark:text-amber-400 inline-flex items-center gap-1.5">
                    <Lock className="w-4 h-4" /> Expected Exact Output (Stored Privately)
                  </span>
                  <textarea
                    rows={3}
                    value={expectedOutput}
                    onChange={(e) => setExpectedOutput(e.target.value)}
                    className="w-full p-2.5 rounded-lg border border-amber-300 dark:border-amber-800 font-mono text-xs bg-white dark:bg-slate-900"
                  />
                </label>
              )}

              <label className="md:col-span-2 space-y-1">
                <span className="font-semibold text-amber-700 dark:text-amber-400 inline-flex items-center gap-1">
                  <Lock className="w-3.5 h-3.5" /> Reference Solution (Evaluator-Only)
                </span>
                <textarea rows={3} value={referenceSolution} onChange={(e) => setReferenceSolution(e.target.value)} className="w-full p-2.5 rounded-lg border border-slate-300 dark:border-slate-700 font-mono text-xs bg-white dark:bg-slate-800" />
              </label>

              <label className="md:col-span-2 space-y-1">
                <span className="font-semibold text-amber-700 dark:text-amber-400">Explanation / Rubric (Evaluator-Only)</span>
                <textarea rows={2} value={explanation} onChange={(e) => setExplanation(e.target.value)} className="w-full p-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800" />
              </label>

              <div className="md:col-span-2 flex flex-wrap gap-6 pt-2">
                <label className="inline-flex items-center gap-2 text-sm cursor-pointer">
                  <input type="checkbox" checked={isPublished} onChange={(e) => setIsPublished(e.target.checked)} />
                  Published (visible to authorized students)
                </label>
                <label className="inline-flex items-center gap-2 text-sm cursor-pointer">
                  <input type="checkbox" checked={isPracticeAllowed} onChange={(e) => setIsPracticeAllowed(e.target.checked)} />
                  Available in Practice Question Bank
                </label>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
              <button type="button" onClick={() => setShowEditor(false)} className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-sm font-semibold">
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm disabled:opacity-50"
              >
                <Save className="w-4 h-4" />
                {saving ? 'Saving...' : 'Save Question'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
