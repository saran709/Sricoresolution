import { UserRole } from './index';

export type QuestionType =
  | 'mcq'
  | 'predict_output'
  | 'find_error'
  | 'complete_code'
  | 'programming'
  | 'real_world';

export type DifficultyLevel = 'beginner' | 'intermediate' | 'advanced' | 'expert';

export type AssessmentStatus = 'draft' | 'scheduled' | 'active' | 'completed' | 'archived';

export type AssessmentVisibility = 'public' | 'private' | 'group';

export type AssessmentCategory =
  | 'internship_recruitment'
  | 'student_exam'
  | 'skill_evaluation'
  | 'employee_assessment'
  | 'training_program'
  | 'certification';

export type ExecutionStatus =
  | 'Accepted'
  | 'Wrong Answer'
  | 'Runtime Error'
  | 'Time Limit Exceeded'
  | 'Compilation Error'
  | 'Internal Error'
  | 'Pending';

export type AttemptStatus = 'in_progress' | 'submitted' | 'evaluating' | 'evaluated' | 'expired';

export type PythonTopic =
  | 'Variables and data types'
  | 'Operators'
  | 'Conditional statements'
  | 'Loops'
  | 'Functions'
  | 'Strings'
  | 'Lists and tuples'
  | 'Dictionaries and sets'
  | 'Recursion'
  | 'Object-oriented programming'
  | 'File handling'
  | 'Exception handling'
  | 'Searching and sorting'
  | 'Algorithms and data structures';

export interface TestCase {
  id: string;
  input: string;
  expectedOutput: string;
  isHidden?: boolean;
  marks?: number;
  explanation?: string;
}

export interface QuestionOption {
  id: string;
  text: string;
}

/**
 * Public question document stored in `codingQuestions/{questionId}`.
 * NEVER contains private/hidden test cases, answer keys, or reference solutions.
 */
export interface CodingQuestion {
  id?: string;
  title: string;
  description: string;
  type: QuestionType;
  difficulty: DifficultyLevel;
  category: string;
  topic: PythonTopic | string;
  tags?: string[];
  marks: number;
  // Code problem fields
  codeSnippet?: string; // For predict_output / find_error
  starterCode?: string;
  inputFormat?: string;
  outputFormat?: string;
  constraints?: string;
  sampleInputs?: string[];
  sampleOutputs?: string[];
  publicTestCases: TestCase[];
  // MCQ / objective options (without marking which is correct!)
  options?: QuestionOption[];
  // Execution limits
  timeLimitSeconds: number;
  memoryLimitMb: number;
  // Metadata
  isPublished: boolean;
  isPracticeAllowed: boolean;
  createdBy: string;
  updatedBy?: string;
  createdAt?: any;
  updatedAt?: any;
}

/**
 * Strictly private document stored in `codingQuestionSecrets/{questionId}`.
 * Only readable/writable by evaluators/admins or trusted backend Admin SDK.
 */
export interface CodingQuestionSecret {
  questionId: string;
  privateTestCases: TestCase[];
  correctOptionId?: string; // For mcq / find_error with options
  expectedOutput?: string; // For predict_output
  referenceSolution?: string;
  explanation?: string;
  updatedBy?: string;
  updatedAt?: any;
}

export interface AssessmentQuestionRef {
  questionId: string;
  order: number;
  marks: number;
  negativeMarks?: number;
}

export interface CodingAssessment {
  id?: string;
  title: string;
  description: string;
  category: AssessmentCategory;
  difficulty: DifficultyLevel;
  durationMinutes: number;
  startAt?: any; // Timestamp or ISO string
  endAt?: any;   // Timestamp or ISO string
  maxAttempts: number;
  totalMarks: number;
  passingMarks: number;
  questions: AssessmentQuestionRef[];
  randomizeOrder: boolean;
  allowNegativeMarking: boolean;
  visibility: AssessmentVisibility;
  eligibleGroupIds: string[];
  eligibleRoles?: UserRole[];
  instructions: string;
  status: AssessmentStatus;
  autoReleaseResults: boolean;
  enableCertificate: boolean;
  certificateMinPercentage: number;
  certificateSignerName?: string;
  certificateSignerTitle?: string;
  createdBy: string;
  createdAt?: any;
  updatedAt?: any;
}

export interface AssessmentGroup {
  id?: string;
  name: string;
  description: string;
  type: 'intern_batch' | 'training_group' | 'student_cohort' | 'employee_team' | 'custom';
  memberIds: string[];
  memberEmails?: string[];
  createdBy: string;
  createdAt?: any;
  updatedAt?: any;
}

export interface AssessmentAssignment {
  id?: string;
  assessmentId: string;
  assessmentTitle?: string;
  targetType: 'user' | 'group' | 'all';
  userId?: string;
  groupId?: string;
  assignedBy: string;
  dueAt?: any;
  status: 'assigned' | 'started' | 'completed' | 'revoked';
  createdAt?: any;
}

export interface AttemptAnswer {
  questionId: string;
  code?: string;
  selectedOptionId?: string;
  predictedOutput?: string;
  lastSavedAt?: string;
}

export interface AssessmentAttempt {
  id?: string;
  assessmentId: string;
  userId: string;
  userName?: string;
  userEmail?: string;
  attemptNumber: number;
  status: AttemptStatus;
  questionOrder: string[];
  answers: Record<string, AttemptAnswer>;
  startedAt: any;
  expiresAt: any;
  submittedAt?: any;
  lastAutosaveAt?: any;
  serverVerified?: boolean;
  totalMarks?: number;
  scoreObtained?: number;
  percentage?: number;
  passed?: boolean;
}

export interface TestCaseExecutionResult {
  testCaseId: string;
  isHidden: boolean;
  passed: boolean;
  status: ExecutionStatus;
  input?: string; // Omitted for hidden test cases
  expectedOutput?: string; // Omitted for hidden test cases
  actualOutput?: string; // Omitted for hidden test cases
  stderr?: string;
  executionTimeMs?: number;
  memoryKb?: number;
}

export interface QuestionSubmissionEvaluation {
  questionId: string;
  questionTitle: string;
  questionType: QuestionType;
  topic: string;
  maxMarks: number;
  marksObtained: number;
  status: ExecutionStatus;
  isCorrect: boolean;
  submittedCode?: string;
  selectedOptionId?: string;
  predictedOutput?: string;
  testCasesPassed: number;
  testCasesTotal: number;
  hiddenPassed: number;
  hiddenTotal: number;
  testCaseResults: TestCaseExecutionResult[];
  executionTimeMs?: number;
  memoryKb?: number;
  errorMessage?: string;
}

export interface AssessmentSubmission {
  id?: string;
  attemptId: string;
  assessmentId: string;
  assessmentTitle: string;
  userId: string;
  userName: string;
  userEmail: string;
  attemptNumber: number;
  evaluations: QuestionSubmissionEvaluation[];
  totalMarks: number;
  marksObtained: number;
  percentage: number;
  passed: boolean;
  overallStatus: ExecutionStatus;
  evaluatorFeedback?: string;
  privateEvaluatorComments?: string; // Only visible to evaluators/admins
  reviewedBy?: string;
  reviewedAt?: any;
  submittedAt: any;
  evaluatedAt?: any;
  evaluationMode: 'server_authoritative' | 'manual_review';
}

export interface TopicPerformance {
  topic: string;
  marksObtained: number;
  maxMarks: number;
  percentage: number;
  questionsCount: number;
  passedCount: number;
}

export interface AssessmentResult {
  id?: string;
  submissionId: string;
  attemptId: string;
  assessmentId: string;
  assessmentTitle: string;
  userId: string;
  userName: string;
  userEmail: string;
  submittedAt: any;
  totalMarks: number;
  marksObtained: number;
  percentage: number;
  passed: boolean;
  correctCount: number;
  incorrectCount: number;
  topicPerformance: TopicPerformance[];
  questionResults: Array<{
    questionId: string;
    questionTitle: string;
    questionType: QuestionType;
    topic: string;
    marksObtained: number;
    maxMarks: number;
    status: ExecutionStatus;
    testCasesPassed: number;
    testCasesTotal: number;
    executionTimeMs?: number;
    memoryKb?: number;
    submittedCode?: string;
    errorMessage?: string;
  }>;
  evaluatorFeedback?: string;
  released: boolean;
  releasedBy?: string;
  releasedAt?: any;
  certificateId?: string;
  createdAt?: any;
}

export interface AssessmentCertificate {
  id?: string;
  certificateId: string; // Public human-readable ID e.g. SCS-PY-2026-XXXXXX
  resultId: string;
  assessmentId: string;
  assessmentTitle: string;
  userId: string;
  studentName: string;
  studentEmail?: string;
  score: number;
  totalMarks: number;
  percentage: number;
  completionDate: any;
  companyName: string;
  signerName: string;
  signerTitle: string;
  verificationUrl: string;
  status: 'valid' | 'revoked';
  issuedBy: string;
  issuedAt: any;
}

export interface AssessmentAuditLog {
  id?: string;
  action: string;
  performedBy: string;
  performedByEmail?: string;
  performedByRole?: string;
  resourceType:
    | 'question'
    | 'assessment'
    | 'assignment'
    | 'attempt'
    | 'submission'
    | 'result'
    | 'group'
    | 'certificate'
    | 'execution'
    | 'config';
  resourceId: string;
  details: string;
  metadata?: Record<string, any>;
  timestamp: any;
}

export interface CodingPlatformConfig {
  defaultTimeLimitSeconds: number;
  defaultMemoryLimitMb: number;
  maxExecutionsPerMinute: number;
  allowPublicPractice: boolean;
  allowLeaderboard: boolean;
  companyName: string;
  defaultSignerName: string;
  defaultSignerTitle: string;
  updatedBy?: string;
  updatedAt?: any;
}

export interface CodeExecutionRequest {
  code: string;
  stdin?: string;
  timeLimitSeconds?: number;
  memoryLimitMb?: number;
  testCases?: Array<{
    id: string;
    input: string;
    expectedOutput: string;
  }>;
}

export interface CodeExecutionResult {
  status: ExecutionStatus;
  stdout: string;
  stderr: string;
  compileOutput?: string;
  exitCode?: number | null;
  executionTimeMs?: number;
  memoryKb?: number;
  provider: string;
  testResults?: Array<{
    id: string;
    passed: boolean;
    status: ExecutionStatus;
    input: string;
    expectedOutput: string;
    actualOutput: string;
    stderr: string;
    executionTimeMs?: number;
    memoryKb?: number;
  }>;
}
