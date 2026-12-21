import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { auth, db } from '../firebase';
import type {
  AssessmentAssignment,
  AssessmentAttempt,
  AssessmentAuditLog,
  AssessmentCertificate,
  AssessmentGroup,
  AssessmentResult,
  AssessmentSubmission,
  CodeExecutionRequest,
  CodeExecutionResult,
  CodingAssessment,
  CodingPlatformConfig,
  CodingQuestion,
  CodingQuestionSecret,
} from '../../types/coding';
import { generateCertificateCode } from './constants';

export interface BackendCodingStatus {
  execution: {
    configured: boolean;
    provider: 'judge0' | 'piston' | 'none';
    language: string;
    message: string;
  };
  serverEvaluation: {
    configured: boolean;
    message: string;
  };
}

async function getIdTokenHeader(): Promise<Record<string, string>> {
  const user = auth.currentUser;
  if (!user) return {};
  try {
    const token = await user.getIdToken();
    return { Authorization: `Bearer ${token}` };
  } catch {
    return {};
  }
}

export async function fetchCodingBackendStatus(): Promise<BackendCodingStatus> {
  try {
    const res = await fetch('/api/coding/status');
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    return await res.json();
  } catch {
    return {
      execution: {
        configured: false,
        provider: 'none',
        language: 'Python 3',
        message: 'Could not reach backend status endpoint (/api/coding/status).',
      },
      serverEvaluation: {
        configured: false,
        message: 'Could not verify backend Firebase Admin SDK status.',
      },
    };
  }
}

export async function executePythonCode(
  payload: CodeExecutionRequest
): Promise<CodeExecutionResult & { error?: string; unconfigured?: boolean }> {
  const headers = {
    'Content-Type': 'application/json',
    ...(await getIdTokenHeader()),
  };

  try {
    const res = await fetch('/api/coding/execute', {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
    });

    const data = await res.json().catch(() => ({}));
    if (res.status === 503) {
      return {
        status: 'Internal Error',
        stdout: '',
        stderr: data.error || 'Python execution engine is not configured.',
        provider: 'none',
        error: data.error,
        unconfigured: true,
      };
    }

    if (!res.ok) {
      return {
        status: 'Internal Error',
        stdout: '',
        stderr: data.error || `Execution failed (HTTP ${res.status}).`,
        provider: data.provider || 'none',
        error: data.error,
      };
    }

    return data as CodeExecutionResult;
  } catch {
    return {
      status: 'Internal Error',
      stdout: '',
      stderr: 'Network error communicating with the execution service (/api/coding/execute).',
      provider: 'none',
      error: 'Network error',
    };
  }
}

export async function startAssessmentAttemptApi(assessmentId: string) {
  const headers = {
    'Content-Type': 'application/json',
    ...(await getIdTokenHeader()),
  };

  const res = await fetch('/api/coding/start-attempt', {
    method: 'POST',
    headers,
    body: JSON.stringify({ assessmentId }),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Unable to start assessment (HTTP ${res.status}).`);
  }
  return data as { attempt: AssessmentAttempt; resumed: boolean };
}

export async function submitAssessmentAttemptApi(
  attemptId: string,
  answers: AssessmentAttempt['answers']
) {
  const headers = {
    'Content-Type': 'application/json',
    ...(await getIdTokenHeader()),
  };

  const res = await fetch('/api/coding/submit-attempt', {
    method: 'POST',
    headers,
    body: JSON.stringify({ attemptId, answers }),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Unable to submit assessment (HTTP ${res.status}).`);
  }
  return data as {
    submissionId: string;
    resultId: string;
    released: boolean;
    evaluationMode: string;
    message: string;
    totalMarks?: number;
    marksObtained?: number;
    percentage?: number;
    passed?: boolean;
    correctCount?: number;
    incorrectCount?: number;
    certificateId?: string;
  };
}

// ============================================================================
// Audit Logs
// ============================================================================
export async function logAssessmentAudit(
  action: string,
  performedBy: string,
  resourceType: AssessmentAuditLog['resourceType'],
  resourceId: string,
  details: string,
  performedByEmail?: string,
  performedByRole?: string,
  metadata?: Record<string, any>
) {
  try {
    await addDoc(collection(db, 'assessmentAuditLogs'), {
      action,
      performedBy,
      performedByEmail: performedByEmail || '',
      performedByRole: performedByRole || '',
      resourceType,
      resourceId,
      details,
      ...(metadata ? { metadata } : {}),
      timestamp: serverTimestamp(),
    });
  } catch (err) {
    console.warn('Could not write assessment audit log:', err);
  }
}

export async function listAssessmentAuditLogs(max = 100): Promise<AssessmentAuditLog[]> {
  const snap = await getDocs(
    query(collection(db, 'assessmentAuditLogs'), orderBy('timestamp', 'desc'), limit(max))
  );
  return snap.docs.map((d) => ({ id: d.id, ...d.data() } as AssessmentAuditLog));
}

// ============================================================================
// Questions (Public + Strictly Private Secrets)
// ============================================================================
export async function listQuestions(options?: {
  onlyPublished?: boolean;
  onlyPractice?: boolean;
}): Promise<CodingQuestion[]> {
  const col = collection(db, 'codingQuestions');
  let q = query(col);
  if (options?.onlyPublished && options?.onlyPractice) {
    q = query(col, where('isPublished', '==', true), where('isPracticeAllowed', '==', true));
  } else if (options?.onlyPublished) {
    q = query(col, where('isPublished', '==', true));
  }
  const snap = await getDocs(q);
  const items = snap.docs.map((d) => ({ id: d.id, ...d.data() } as CodingQuestion));
  return items.sort((a, b) => {
    const tA = a.createdAt?.seconds || 0;
    const tB = b.createdAt?.seconds || 0;
    return tB - tA;
  });
}

export async function getQuestion(questionId: string): Promise<CodingQuestion | null> {
  const snap = await getDoc(doc(db, 'codingQuestions', questionId));
  if (!snap.exists()) return null;
  return { id: snap.id, ...snap.data() } as CodingQuestion;
}

export async function getQuestionSecret(questionId: string): Promise<CodingQuestionSecret | null> {
  const snap = await getDoc(doc(db, 'codingQuestionSecrets', questionId));
  if (!snap.exists()) return null;
  return snap.data() as CodingQuestionSecret;
}

export async function saveQuestionWithSecret(
  question: Omit<CodingQuestion, 'id' | 'createdAt' | 'updatedAt'>,
  secret: Omit<CodingQuestionSecret, 'questionId' | 'updatedAt'>,
  userId: string,
  existingId?: string,
  userEmail?: string,
  userRole?: string
): Promise<string> {
  let questionId = existingId;

  if (questionId) {
    await updateDoc(doc(db, 'codingQuestions', questionId), {
      ...question,
      updatedBy: userId,
      updatedAt: serverTimestamp(),
    });
  } else {
    const ref = await addDoc(collection(db, 'codingQuestions'), {
      ...question,
      createdBy: userId,
      updatedBy: userId,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    questionId = ref.id;
  }

  await setDoc(
    doc(db, 'codingQuestionSecrets', questionId),
    {
      ...secret,
      questionId,
      updatedBy: userId,
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  );

  await logAssessmentAudit(
    existingId ? 'QUESTION_UPDATED' : 'QUESTION_CREATED',
    userId,
    'question',
    questionId,
    `${existingId ? 'Updated' : 'Created'} question "${question.title}" (${question.type}, ${question.difficulty})`,
    userEmail,
    userRole
  );

  return questionId;
}

export async function deleteQuestionWithSecret(
  questionId: string,
  title: string,
  userId: string,
  userEmail?: string,
  userRole?: string
) {
  await Promise.all([
    deleteDoc(doc(db, 'codingQuestions', questionId)),
    deleteDoc(doc(db, 'codingQuestionSecrets', questionId)).catch(() => {}),
  ]);
  await logAssessmentAudit(
    'QUESTION_DELETED',
    userId,
    'question',
    questionId,
    `Deleted question "${title}"`,
    userEmail,
    userRole
  );
}

// ============================================================================
// Assessments
// ============================================================================
export async function listAssessments(onlyStudentVisible = false): Promise<CodingAssessment[]> {
  const col = collection(db, 'codingAssessments');
  const q = onlyStudentVisible
    ? query(col, where('status', 'in', ['scheduled', 'active', 'completed']))
    : query(col);
  const snap = await getDocs(q);
  const items = snap.docs.map((d) => ({ id: d.id, ...d.data() } as CodingAssessment));
  return items.sort((a, b) => {
    const tA = a.createdAt?.seconds || 0;
    const tB = b.createdAt?.seconds || 0;
    return tB - tA;
  });
}

export async function getAssessment(assessmentId: string): Promise<CodingAssessment | null> {
  const snap = await getDoc(doc(db, 'codingAssessments', assessmentId));
  if (!snap.exists()) return null;
  return { id: snap.id, ...snap.data() } as CodingAssessment;
}

export async function saveAssessment(
  assessment: Omit<CodingAssessment, 'id' | 'createdAt' | 'updatedAt'>,
  userId: string,
  existingId?: string,
  userEmail?: string,
  userRole?: string
): Promise<string> {
  let id = existingId;
  if (id) {
    await updateDoc(doc(db, 'codingAssessments', id), {
      ...assessment,
      updatedAt: serverTimestamp(),
    });
  } else {
    const ref = await addDoc(collection(db, 'codingAssessments'), {
      ...assessment,
      createdBy: userId,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    id = ref.id;
  }

  await logAssessmentAudit(
    existingId ? 'ASSESSMENT_UPDATED' : 'ASSESSMENT_CREATED',
    userId,
    'assessment',
    id,
    `${existingId ? 'Updated' : 'Created'} assessment "${assessment.title}" (${assessment.status})`,
    userEmail,
    userRole
  );

  return id;
}

export async function deleteAssessment(
  id: string,
  title: string,
  userId: string,
  userEmail?: string,
  userRole?: string
) {
  await deleteDoc(doc(db, 'codingAssessments', id));
  await logAssessmentAudit(
    'ASSESSMENT_DELETED',
    userId,
    'assessment',
    id,
    `Deleted assessment "${title}"`,
    userEmail,
    userRole
  );
}

// ============================================================================
// Groups & Assignments
// ============================================================================
export async function listGroups(): Promise<AssessmentGroup[]> {
  const snap = await getDocs(collection(db, 'assessmentGroups'));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() } as AssessmentGroup));
}

export async function saveGroup(
  group: Omit<AssessmentGroup, 'id' | 'createdAt' | 'updatedAt'>,
  userId: string,
  existingId?: string
): Promise<string> {
  if (existingId) {
    await updateDoc(doc(db, 'assessmentGroups', existingId), {
      ...group,
      updatedAt: serverTimestamp(),
    });
    await logAssessmentAudit('GROUP_UPDATED', userId, 'group', existingId, `Updated group "${group.name}"`);
    return existingId;
  }
  const ref = await addDoc(collection(db, 'assessmentGroups'), {
    ...group,
    createdBy: userId,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  await logAssessmentAudit('GROUP_CREATED', userId, 'group', ref.id, `Created group "${group.name}"`);
  return ref.id;
}

export async function deleteGroup(id: string, name: string, userId: string) {
  await deleteDoc(doc(db, 'assessmentGroups', id));
  await logAssessmentAudit('GROUP_DELETED', userId, 'group', id, `Deleted group "${name}"`);
}

export async function listAssignments(assessmentId?: string): Promise<AssessmentAssignment[]> {
  const col = collection(db, 'assessmentAssignments');
  const q = assessmentId ? query(col, where('assessmentId', '==', assessmentId)) : query(col);
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...d.data() } as AssessmentAssignment));
}

export async function createAssignment(
  assignment: Omit<AssessmentAssignment, 'id' | 'createdAt'>,
  userId: string
): Promise<string> {
  const ref = await addDoc(collection(db, 'assessmentAssignments'), {
    ...assignment,
    assignedBy: userId,
    createdAt: serverTimestamp(),
  });
  await logAssessmentAudit(
    'ASSESSMENT_ASSIGNED',
    userId,
    'assignment',
    ref.id,
    `Assigned assessment "${assignment.assessmentTitle || assignment.assessmentId}" to ${assignment.targetType}`
  );
  return ref.id;
}

// ============================================================================
// Attempts, Submissions & Results
// ============================================================================
export async function listUserAttempts(userId: string): Promise<AssessmentAttempt[]> {
  const snap = await getDocs(
    query(collection(db, 'assessmentAttempts'), where('userId', '==', userId))
  );
  return snap.docs.map((d) => ({ id: d.id, ...d.data() } as AssessmentAttempt));
}

export async function autosaveAttemptAnswers(
  attemptId: string,
  answers: AssessmentAttempt['answers']
) {
  await updateDoc(doc(db, 'assessmentAttempts', attemptId), {
    answers,
    lastAutosaveAt: serverTimestamp(),
  });
}

export async function listAllSubmissions(max = 200): Promise<AssessmentSubmission[]> {
  const snap = await getDocs(
    query(collection(db, 'assessmentSubmissions'), orderBy('submittedAt', 'desc'), limit(max))
  );
  return snap.docs.map((d) => ({ id: d.id, ...d.data() } as AssessmentSubmission));
}

export async function listUserSubmissions(userId: string): Promise<AssessmentSubmission[]> {
  const snap = await getDocs(
    query(collection(db, 'assessmentSubmissions'), where('userId', '==', userId))
  );
  return snap.docs
    .map((d) => ({ id: d.id, ...d.data() } as AssessmentSubmission))
    .sort((a, b) => (b.submittedAt?.seconds || 0) - (a.submittedAt?.seconds || 0));
}

export async function reviewSubmission(
  submissionId: string,
  reviewerId: string,
  evaluatorFeedback: string,
  privateEvaluatorComments: string,
  releaseResult: boolean,
  updatedMarks?: number
) {
  const subRef = doc(db, 'assessmentSubmissions', submissionId);
  const subSnap = await getDoc(subRef);
  if (!subSnap.exists()) throw new Error('Submission not found.');
  const subData = subSnap.data() as AssessmentSubmission;

  const finalMarks = typeof updatedMarks === 'number' ? updatedMarks : subData.marksObtained;
  const pct = subData.totalMarks > 0 ? Math.round((finalMarks / subData.totalMarks) * 1000) / 10 : 0;

  await updateDoc(subRef, {
    evaluatorFeedback,
    privateEvaluatorComments,
    marksObtained: finalMarks,
    percentage: pct,
    reviewedBy: reviewerId,
    reviewedAt: serverTimestamp(),
  });

  // Update matching result if present
  const resSnap = await getDocs(
    query(collection(db, 'assessmentResults'), where('submissionId', '==', submissionId))
  );
  if (!resSnap.empty) {
    const resDoc = resSnap.docs[0];
    await updateDoc(doc(db, 'assessmentResults', resDoc.id), {
      evaluatorFeedback,
      marksObtained: finalMarks,
      percentage: pct,
      ...(releaseResult
        ? {
            released: true,
            releasedBy: reviewerId,
            releasedAt: serverTimestamp(),
          }
        : {}),
    });
  }

  await logAssessmentAudit(
    releaseResult ? 'RESULT_RELEASED' : 'SUBMISSION_REVIEWED',
    reviewerId,
    'submission',
    submissionId,
    `${releaseResult ? 'Released result and saved' : 'Saved'} feedback for submission ${submissionId}`
  );
}

export async function listUserResults(userId: string): Promise<AssessmentResult[]> {
  const snap = await getDocs(
    query(
      collection(db, 'assessmentResults'),
      where('userId', '==', userId),
      where('released', '==', true)
    )
  );
  return snap.docs
    .map((d) => ({ id: d.id, ...d.data() } as AssessmentResult))
    .sort((a, b) => (b.submittedAt?.seconds || 0) - (a.submittedAt?.seconds || 0));
}

export async function listAllResults(max = 200): Promise<AssessmentResult[]> {
  const snap = await getDocs(
    query(collection(db, 'assessmentResults'), orderBy('submittedAt', 'desc'), limit(max))
  );
  return snap.docs.map((d) => ({ id: d.id, ...d.data() } as AssessmentResult));
}

export async function getResultById(resultId: string): Promise<AssessmentResult | null> {
  const snap = await getDoc(doc(db, 'assessmentResults', resultId));
  if (!snap.exists()) return null;
  return { id: snap.id, ...snap.data() } as AssessmentResult;
}

// ============================================================================
// Certificates
// ============================================================================
export async function listUserCertificates(userId: string): Promise<AssessmentCertificate[]> {
  const snap = await getDocs(
    query(collection(db, 'assessmentCertificates'), where('userId', '==', userId))
  );
  return snap.docs.map((d) => ({ id: d.id, ...d.data() } as AssessmentCertificate));
}

export async function listAllCertificates(): Promise<AssessmentCertificate[]> {
  const snap = await getDocs(collection(db, 'assessmentCertificates'));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() } as AssessmentCertificate));
}

export async function getCertificateByCode(certCode: string): Promise<AssessmentCertificate | null> {
  const normalized = certCode.trim().toUpperCase();
  if (!normalized) return null;
  const snap = await getDoc(doc(db, 'assessmentCertificates', normalized));
  if (!snap.exists()) return null;
  return { id: snap.id, ...snap.data() } as AssessmentCertificate;
}

export async function issueCertificateForResult(
  result: AssessmentResult,
  issuerId: string,
  signerName = 'Authorized Signatory',
  signerTitle = 'Director, Sri Core Solutions',
  companyName = 'Sri Core Solutions'
): Promise<AssessmentCertificate> {
  const certId = generateCertificateCode();
  const origin =
    typeof window !== 'undefined'
      ? window.location.origin
      : 'https://sricoresolution.vercel.app';

  const cert: AssessmentCertificate = {
    certificateId: certId,
    resultId: result.id!,
    assessmentId: result.assessmentId,
    assessmentTitle: result.assessmentTitle,
    userId: result.userId,
    studentName: result.userName,
    studentEmail: result.userEmail,
    score: result.marksObtained,
    totalMarks: result.totalMarks,
    percentage: result.percentage,
    completionDate: result.submittedAt || serverTimestamp(),
    companyName,
    signerName,
    signerTitle,
    verificationUrl: `${origin}/verify-certificate/${certId}`,
    status: 'valid',
    issuedBy: issuerId,
    issuedAt: serverTimestamp(),
  };

  await setDoc(doc(db, 'assessmentCertificates', certId), cert);
  if (result.id) {
    await updateDoc(doc(db, 'assessmentResults', result.id), { certificateId: certId });
  }
  await logAssessmentAudit(
    'CERTIFICATE_ISSUED',
    issuerId,
    'certificate',
    certId,
    `Issued certificate ${certId} to ${result.userName} for "${result.assessmentTitle}"`
  );
  return cert;
}

export async function setCertificateStatus(
  certId: string,
  status: 'valid' | 'revoked',
  actorId: string
) {
  await updateDoc(doc(db, 'assessmentCertificates', certId), { status });
  await logAssessmentAudit(
    status === 'revoked' ? 'CERTIFICATE_REVOKED' : 'CERTIFICATE_RESTORED',
    actorId,
    'certificate',
    certId,
    `Set certificate ${certId} status to ${status}`
  );
}

// ============================================================================
// Platform Configuration
// ============================================================================
export const DEFAULT_PLATFORM_CONFIG: CodingPlatformConfig = {
  defaultTimeLimitSeconds: 3,
  defaultMemoryLimitMb: 128,
  maxExecutionsPerMinute: 20,
  allowPublicPractice: true,
  allowLeaderboard: true,
  companyName: 'Sri Core Solutions',
  defaultSignerName: 'Authorized Signatory',
  defaultSignerTitle: 'Director, Sri Core Solutions',
};

export async function getPlatformConfig(): Promise<CodingPlatformConfig> {
  const snap = await getDoc(doc(db, 'assessmentConfig', 'general'));
  if (!snap.exists()) return DEFAULT_PLATFORM_CONFIG;
  return { ...DEFAULT_PLATFORM_CONFIG, ...snap.data() } as CodingPlatformConfig;
}

export async function savePlatformConfig(config: CodingPlatformConfig, adminId: string) {
  await setDoc(
    doc(db, 'assessmentConfig', 'general'),
    { ...config, updatedBy: adminId, updatedAt: serverTimestamp() },
    { merge: true }
  );
  await logAssessmentAudit('CONFIG_UPDATED', adminId, 'config', 'general', 'Updated coding assessment platform settings');
}
