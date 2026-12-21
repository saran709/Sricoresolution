import {
  AssessmentCategory,
  AssessmentStatus,
  DifficultyLevel,
  ExecutionStatus,
  PythonTopic,
  QuestionType,
} from '../../types/coding';

export const PYTHON_TOPICS: PythonTopic[] = [
  'Variables and data types',
  'Operators',
  'Conditional statements',
  'Loops',
  'Functions',
  'Strings',
  'Lists and tuples',
  'Dictionaries and sets',
  'Recursion',
  'Object-oriented programming',
  'File handling',
  'Exception handling',
  'Searching and sorting',
  'Algorithms and data structures',
];

export const DIFFICULTY_LEVELS: Array<{ value: DifficultyLevel; label: string; badgeClass: string }> = [
  { value: 'beginner', label: 'Beginner', badgeClass: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300' },
  { value: 'intermediate', label: 'Intermediate', badgeClass: 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300' },
  { value: 'advanced', label: 'Advanced', badgeClass: 'bg-orange-100 text-orange-800 dark:bg-orange-950/60 dark:text-orange-300' },
  { value: 'expert', label: 'Expert', badgeClass: 'bg-red-100 text-red-800 dark:bg-red-950/60 dark:text-red-300' },
];

export const QUESTION_TYPES: Array<{ value: QuestionType; label: string; description: string; isCodeBased: boolean }> = [
  { value: 'programming', label: 'Programming Challenge', description: 'Write a full Python 3 program reading stdin and writing stdout', isCodeBased: true },
  { value: 'real_world', label: 'Real-World Problem', description: 'Applied engineering problem with multiple edge cases', isCodeBased: true },
  { value: 'complete_code', label: 'Complete the Code', description: 'Fill in missing logic in starter Python code', isCodeBased: true },
  { value: 'find_error', label: 'Find the Error', description: 'Identify or fix bugs in the given Python snippet', isCodeBased: false },
  { value: 'predict_output', label: 'Predict the Output', description: 'Determine exact stdout of a Python snippet', isCodeBased: false },
  { value: 'mcq', label: 'Multiple Choice (MCQ)', description: 'Conceptual single-choice Python question', isCodeBased: false },
];

export const ASSESSMENT_CATEGORIES: Array<{ value: AssessmentCategory; label: string }> = [
  { value: 'internship_recruitment', label: 'Internship Recruitment' },
  { value: 'student_exam', label: 'Student Technical Exam' },
  { value: 'skill_evaluation', label: 'Skill Evaluation' },
  { value: 'employee_assessment', label: 'Internal Employee Assessment' },
  { value: 'training_program', label: 'Training Program' },
  { value: 'certification', label: 'Python Certification' },
];

export const ASSESSMENT_STATUSES: Array<{ value: AssessmentStatus; label: string; badgeClass: string }> = [
  { value: 'draft', label: 'Draft', badgeClass: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300' },
  { value: 'scheduled', label: 'Scheduled', badgeClass: 'bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300' },
  { value: 'active', label: 'Active', badgeClass: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300' },
  { value: 'completed', label: 'Completed', badgeClass: 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300' },
  { value: 'archived', label: 'Archived', badgeClass: 'bg-zinc-200 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-400' },
];

export const EXECUTION_STATUS_STYLES: Record<ExecutionStatus, string> = {
  Accepted: 'bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800',
  'Wrong Answer': 'bg-rose-100 text-rose-800 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800',
  'Runtime Error': 'bg-orange-100 text-orange-800 border-orange-200 dark:bg-orange-950/60 dark:text-orange-300 dark:border-orange-800',
  'Time Limit Exceeded': 'bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800',
  'Compilation Error': 'bg-red-100 text-red-800 border-red-200 dark:bg-red-950/60 dark:text-red-300 dark:border-red-800',
  'Internal Error': 'bg-slate-200 text-slate-800 border-slate-300 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
  Pending: 'bg-blue-100 text-blue-800 border-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800',
};

export interface PythonStarterTemplate {
  id: string;
  name: string;
  description: string;
  code: string;
  sampleInput?: string;
}

export const PYTHON_STARTER_TEMPLATES: PythonStarterTemplate[] = [
  {
    id: 'basic',
    name: 'Standard I/O',
    description: 'Read input from stdin and print result',
    sampleInput: 'Sri Core Solutions',
    code: `import sys

def solve():
    data = sys.stdin.read().strip()
    if not data:
        print("Hello, Python!")
        return
    print(f"Hello, {data}!")

if __name__ == "__main__":
    solve()
`,
  },
  {
    id: 'array_numbers',
    name: 'Numbers List',
    description: 'Parse space-separated integers',
    sampleInput: '5\n10 20 30 40 50',
    code: `import sys

def solve():
    tokens = sys.stdin.read().split()
    if not tokens:
        return
    n = int(tokens[0])
    nums = list(map(int, tokens[1:n + 1]))
    print(sum(nums))

if __name__ == "__main__":
    solve()
`,
  },
  {
    id: 'oop',
    name: 'OOP Class Template',
    description: 'Class definition and method usage',
    sampleInput: '',
    code: `class Solution:
    def compute(self, values):
        return sorted(values)

if __name__ == "__main__":
    sol = Solution()
    print(sol.compute([5, 2, 9, 1, 5, 6]))
`,
  },
  {
    id: 'algorithms',
    name: 'Fast Algorithm (DSA)',
    description: 'Efficient stdin parsing with collections',
    sampleInput: 'banana',
    code: `import sys
from collections import Counter

def solve():
    text = sys.stdin.read().strip()
    counts = Counter(text)
    for ch, count in sorted(counts.items()):
        print(f"{ch}: {count}")

if __name__ == "__main__":
    solve()
`,
  },
];

export const MONACO_EDITOR_THEMES = [
  { id: 'vs-dark', label: 'VS Dark', mode: 'dark' as const },
  { id: 'vs', label: 'VS Light', mode: 'light' as const },
  { id: 'hc-black', label: 'High Contrast Dark', mode: 'dark' as const },
  { id: 'hc-light', label: 'High Contrast Light', mode: 'light' as const },
];

export function formatTimestamp(value: any): string {
  if (!value) return 'N/A';
  try {
    if (typeof value?.toDate === 'function') {
      return value.toDate().toLocaleString();
    }
    if (value?.seconds) {
      return new Date(value.seconds * 1000).toLocaleString();
    }
    const d = new Date(value);
    if (!Number.isNaN(d.getTime())) {
      return d.toLocaleString();
    }
  } catch {
    // ignore
  }
  return String(value);
}

export function formatDateOnly(value: any): string {
  if (!value) return 'N/A';
  try {
    if (typeof value?.toDate === 'function') {
      return value.toDate().toLocaleDateString();
    }
    if (value?.seconds) {
      return new Date(value.seconds * 1000).toLocaleDateString();
    }
    const d = new Date(value);
    if (!Number.isNaN(d.getTime())) {
      return d.toLocaleDateString();
    }
  } catch {
    // ignore
  }
  return String(value);
}

export function getDifficultyBadge(difficulty: DifficultyLevel): string {
  return DIFFICULTY_LEVELS.find((d) => d.value === difficulty)?.badgeClass || 'bg-slate-100 text-slate-800';
}

export function getStatusBadge(status: AssessmentStatus): string {
  return ASSESSMENT_STATUSES.find((s) => s.value === status)?.badgeClass || 'bg-slate-100 text-slate-800';
}

export function getExecutionStatusBadge(status: ExecutionStatus): string {
  return EXECUTION_STATUS_STYLES[status] || EXECUTION_STATUS_STYLES.Pending;
}

export function generateCertificateCode(): string {
  const year = new Date().getFullYear();
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let rand = '';
  const bytes = new Uint8Array(6);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
    for (let i = 0; i < bytes.length; i++) {
      rand += alphabet[bytes[i] % alphabet.length];
    }
  } else {
    for (let i = 0; i < 6; i++) {
      rand += alphabet[Math.floor(Math.random() * alphabet.length)];
    }
  }
  return `SCS-PY-${year}-${rand}`;
}

export function isCodeQuestionType(type: QuestionType): boolean {
  return type === 'programming' || type === 'real_world' || type === 'complete_code';
}

export function canManageCodingAssessments(role?: string | null): boolean {
  const normalized = (role || '').toUpperCase();
  return normalized === 'ADMINISTRATOR' || normalized === 'ADMIN' || normalized === 'MENTOR' || normalized === 'EVALUATOR';
}

export function isAdminRole(role?: string | null): boolean {
  const normalized = (role || '').toUpperCase();
  return normalized === 'ADMINISTRATOR' || normalized === 'ADMIN';
}
