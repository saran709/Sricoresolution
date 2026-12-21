import type { Request, Response } from 'express';
import { z } from 'zod';
import {
  getExecutionAdapter,
  getExecutionProviderStatus,
  normalizeOutput,
} from './executionAdapter.js';
import {
  Timestamp,
  FieldValue,
  getAdminDb,
  getAdminSdkInitError,
  isAdminSdkConfigured,
  verifyFirebaseRequest,
} from './firebaseAdmin.js';
import { checkRateLimit } from './rateLimiter.js';
import type {
  ExecutionStatus,
  QuestionSubmissionEvaluation,
  TestCase,
  TestCaseExecutionResult,
  TopicPerformance,
} from '../../types/coding';

const executeSchema = z.object({
  code: z.string().min(1, 'Code cannot be empty').max(64000, 'Code exceeds 64 KB limit'),
  stdin: z.string().max(32000).optional().default(''),
  timeLimitSeconds: z.number().min(1).max(10).optional().default(3),
  memoryLimitMb: z.number().min(32).max(512).optional().default(128),
  testCases: z
    .array(
      z.object({
        id: z.string().min(1).max(120),
        input: z.string().max(16000),
        expectedOutput: z.string().max(16000),
      })
    )
    .max(15)
    .optional(),
});

const startAttemptSchema = z.object({
  assessmentId: z.string().min(1).max(160),
});

const submitAttemptSchema = z.object({
  attemptId: z.string().min(1).max(160),
  answers: z.record(
    z.string(),
    z.object({
      questionId: z.string().min(1).max(160),
      code: z.string().max(64000).optional(),
      selectedOptionId: z.string().max(120).optional(),
      predictedOutput: z.string().max(16000).optional(),
      lastSavedAt: z.string().optional(),
    })
  ),
});

function getClientKey(req: Request, prefix: string): string {
  const forwarded = req.headers['x-forwarded-for'];
  const ip = Array.isArray(forwarded)
    ? forwarded[0]
    : typeof forwarded === 'string'
    ? forwarded.split(',')[0].trim()
    : req.socket?.remoteAddress || 'unknown';
  return `${prefix}:${ip}`;
}

function generateCertId(): string {
  const year = new Date().getFullYear();
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  for (let i = 0; i < 6; i++) {
    suffix += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return `SCS-PY-${year}-${suffix}`;
}

function shuffleArray<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function toMillis(val: any): number | null {
  if (!val) return null;
  if (typeof val?.toMillis === 'function') return val.toMillis();
  if (typeof val?.seconds === 'number') return val.seconds * 1000;
  const d = new Date(val);
  return Number.isNaN(d.getTime()) ? null : d.getTime();
}

export function codingStatusHandler(_req: Request, res: Response) {
  const execution = getExecutionProviderStatus();
  const adminSdkConfigured = isAdminSdkConfigured();

  return res.status(200).json({
    execution,
    serverEvaluation: {
      configured: adminSdkConfigured,
      message: adminSdkConfigured
        ? 'Firebase Admin SDK is configured for server-authoritative exam evaluation.'
        : getAdminSdkInitError() || 'Firebase Admin SDK is not configured.',
    },
  });
}

export async function executeCodeHandler(req: Request, res: Response) {
  const rate = checkRateLimit(getClientKey(req, 'exec'), 20, 60_000);
  if (!rate.allowed) {
    return res.status(429).json({
      error: `Rate limit exceeded. Please wait ${rate.retryAfterSeconds}s before running code again.`,
    });
  }

  const adapter = getExecutionAdapter();
  if (!adapter.configured) {
    return res.status(503).json({
      error:
        'Python code execution engine is not configured on the backend. Configure JUDGE0_API_URL (and optional JUDGE0_API_KEY) or PISTON_API_URL in server environment variables.',
      status: 'Internal Error',
      provider: 'none',
    });
  }

  const parsed = executeSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      error: parsed.error.issues[0]?.message || 'Invalid execution request payload.',
    });
  }

  const { code, stdin, timeLimitSeconds, memoryLimitMb, testCases } = parsed.data;

  try {
    if (testCases && testCases.length > 0) {
      const testResults = [];
      let overallStatus: ExecutionStatus = 'Accepted';
      let totalTimeMs = 0;
      let peakMemoryKb = 0;

      for (const tc of testCases) {
        const result = await adapter.execute({
          code,
          stdin: tc.input,
          expectedOutput: tc.expectedOutput,
          timeLimitSeconds,
          memoryLimitMb,
        });

        const passed = result.status === 'Accepted';
        if (!passed && overallStatus === 'Accepted') {
          overallStatus = result.status;
        }
        if (result.executionTimeMs) totalTimeMs += result.executionTimeMs;
        if (result.memoryKb && result.memoryKb > peakMemoryKb) peakMemoryKb = result.memoryKb;

        testResults.push({
          id: tc.id,
          passed,
          status: result.status,
          input: tc.input,
          expectedOutput: tc.expectedOutput,
          actualOutput: result.stdout,
          stderr: result.stderr || result.compileOutput,
          executionTimeMs: result.executionTimeMs,
          memoryKb: result.memoryKb,
        });
      }

      const firstFailure = testResults.find((t) => !t.passed);
      return res.status(200).json({
        status: overallStatus,
        stdout: firstFailure ? firstFailure.actualOutput : testResults[0]?.actualOutput || '',
        stderr: firstFailure ? firstFailure.stderr : '',
        compileOutput: '',
        executionTimeMs: totalTimeMs || undefined,
        memoryKb: peakMemoryKb || undefined,
        provider: adapter.name,
        testResults,
      });
    }

    const result = await adapter.execute({
      code,
      stdin,
      timeLimitSeconds,
      memoryLimitMb,
    });

    return res.status(200).json(result);
  } catch (err: any) {
    console.error('Coding execution error:', err);
    return res.status(500).json({
      error: 'Unexpected error while executing Python code.',
      status: 'Internal Error',
      provider: adapter.name,
    });
  }
}

export async function startAttemptHandler(req: Request, res: Response) {
  if (!isAdminSdkConfigured()) {
    return res.status(503).json({
      error: getAdminSdkInitError() || 'Server-authoritative attempt management is not configured.',
    });
  }

  const user = await verifyFirebaseRequest(req);
  if (!user) {
    return res.status(401).json({ error: 'Authentication required. Please sign in.' });
  }

  const parsed = startAttemptSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid assessmentId.' });
  }

  const adminDb = getAdminDb()!;
  const { assessmentId } = parsed.data;

  try {
    const assessmentSnap = await adminDb.collection('codingAssessments').doc(assessmentId).get();
    if (!assessmentSnap.exists) {
      return res.status(404).json({ error: 'Assessment not found.' });
    }

    const assessment = assessmentSnap.data()!;
    const nowMs = Date.now();

    if (!user.isEvaluator && assessment.status !== 'active') {
      return res.status(403).json({ error: `This assessment is currently ${assessment.status} and cannot be started.` });
    }

    const startMs = toMillis(assessment.startAt);
    const endMs = toMillis(assessment.endAt);
    if (!user.isEvaluator && startMs && nowMs < startMs) {
      return res.status(403).json({ error: 'This assessment has not started yet.' });
    }
    if (!user.isEvaluator && endMs && nowMs > endMs) {
      return res.status(403).json({ error: 'This assessment window has closed.' });
    }

    // Check eligibility for private/group assessments
    if (!user.isEvaluator && assessment.visibility !== 'public') {
      const assignmentSnap = await adminDb
        .collection('assessmentAssignments')
        .where('assessmentId', '==', assessmentId)
        .get();

      let eligible = false;
      for (const docSnap of assignmentSnap.docs) {
        const a = docSnap.data();
        if (a.targetType === 'all' || a.userId === user.uid) {
          eligible = true;
          break;
        }
        if (a.targetType === 'group' && a.groupId) {
          const grp = await adminDb.collection('assessmentGroups').doc(a.groupId).get();
          if (grp.exists && Array.isArray(grp.data()?.memberIds) && grp.data()!.memberIds.includes(user.uid)) {
            eligible = true;
            break;
          }
        }
      }

      if (!eligible && Array.isArray(assessment.eligibleGroupIds) && assessment.eligibleGroupIds.length > 0) {
        for (const gid of assessment.eligibleGroupIds) {
          const grp = await adminDb.collection('assessmentGroups').doc(gid).get();
          if (grp.exists && Array.isArray(grp.data()?.memberIds) && grp.data()!.memberIds.includes(user.uid)) {
            eligible = true;
            break;
          }
        }
      }

      if (!eligible) {
        return res.status(403).json({ error: 'You are not authorized to take this assessment.' });
      }
    }

    // Check existing attempts
    const attemptsSnap = await adminDb
      .collection('assessmentAttempts')
      .where('assessmentId', '==', assessmentId)
      .where('userId', '==', user.uid)
      .get();

    const activeAttempt = attemptsSnap.docs.find((d) => d.data().status === 'in_progress');
    if (activeAttempt) {
      const data = activeAttempt.data();
      const expMs = toMillis(data.expiresAt);
      if (expMs && nowMs < expMs) {
        return res.status(200).json({
          attempt: {
            id: activeAttempt.id,
            ...data,
            startedAt: toMillis(data.startedAt),
            expiresAt: expMs,
          },
          resumed: true,
        });
      }
    }

    const maxAttempts = Number(assessment.maxAttempts) || 1;
    if (!user.isEvaluator && attemptsSnap.size >= maxAttempts) {
      return res.status(403).json({
        error: `Maximum attempts (${maxAttempts}) reached for this assessment.`,
      });
    }

    const baseOrder = Array.isArray(assessment.questions)
      ? [...assessment.questions]
          .sort((a: any, b: any) => (a.order ?? 0) - (b.order ?? 0))
          .map((q: any) => String(q.questionId))
      : [];

    const questionOrder = assessment.randomizeOrder ? shuffleArray(baseOrder) : baseOrder;
    const durationMs = Math.max(1, Number(assessment.durationMinutes) || 30) * 60_000;
    const expiresMs = endMs ? Math.min(nowMs + durationMs, endMs) : nowMs + durationMs;

    const newAttempt = {
      assessmentId,
      userId: user.uid,
      userName: user.name,
      userEmail: user.email,
      attemptNumber: attemptsSnap.size + 1,
      status: 'in_progress',
      questionOrder,
      answers: {},
      startedAt: Timestamp.fromMillis(nowMs),
      expiresAt: Timestamp.fromMillis(expiresMs),
      lastAutosaveAt: Timestamp.fromMillis(nowMs),
      serverVerified: true,
    };

    const ref = await adminDb.collection('assessmentAttempts').add(newAttempt);

    await adminDb.collection('assessmentAuditLogs').add({
      action: 'ATTEMPT_STARTED',
      performedBy: user.uid,
      performedByEmail: user.email,
      performedByRole: user.role,
      resourceType: 'attempt',
      resourceId: ref.id,
      details: `Started attempt #${newAttempt.attemptNumber} for assessment "${assessment.title}"`,
      timestamp: FieldValue.serverTimestamp(),
    });

    return res.status(201).json({
      attempt: {
        id: ref.id,
        ...newAttempt,
        startedAt: nowMs,
        expiresAt: expiresMs,
      },
      resumed: false,
    });
  } catch (err: any) {
    console.error('Error starting attempt:', err);
    return res.status(500).json({ error: 'Failed to start assessment attempt.' });
  }
}

export async function submitAttemptHandler(req: Request, res: Response) {
  if (!isAdminSdkConfigured()) {
    return res.status(503).json({
      error: getAdminSdkInitError() || 'Server-authoritative evaluation is not configured.',
    });
  }

  const rate = checkRateLimit(getClientKey(req, 'submit'), 10, 60_000);
  if (!rate.allowed) {
    return res.status(429).json({
      error: `Too many submission requests. Retry in ${rate.retryAfterSeconds}s.`,
    });
  }

  const user = await verifyFirebaseRequest(req);
  if (!user) {
    return res.status(401).json({ error: 'Authentication required. Please sign in.' });
  }

  const parsed = submitAttemptSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid submission payload.' });
  }

  const adminDb = getAdminDb()!;
  const adapter = getExecutionAdapter();
  const { attemptId, answers } = parsed.data;

  try {
    const attemptRef = adminDb.collection('assessmentAttempts').doc(attemptId);
    const attemptSnap = await attemptRef.get();
    if (!attemptSnap.exists) {
      return res.status(404).json({ error: 'Assessment attempt not found.' });
    }

    const attempt = attemptSnap.data()!;
    if (attempt.userId !== user.uid && !user.isAdmin) {
      return res.status(403).json({ error: 'You are not authorized to submit this attempt.' });
    }

    // Duplicate submission protection
    if (attempt.status === 'submitted' || attempt.status === 'evaluated' || attempt.status === 'evaluating') {
      return res.status(409).json({ error: 'This assessment attempt has already been submitted.' });
    }

    // Lock attempt immediately to prevent race conditions
    const nowMs = Date.now();
    await attemptRef.update({
      status: 'evaluating',
      answers,
      submittedAt: Timestamp.fromMillis(nowMs),
    });

    const assessmentSnap = await adminDb.collection('codingAssessments').doc(attempt.assessmentId).get();
    if (!assessmentSnap.exists) {
      await attemptRef.update({ status: 'in_progress' });
      return res.status(404).json({ error: 'Parent assessment not found.' });
    }
    const assessment = assessmentSnap.data()!;
    const questionRefs = Array.isArray(assessment.questions) ? assessment.questions : [];

    const evaluations: QuestionSubmissionEvaluation[] = [];
    const topicMap = new Map<string, { marksObtained: number; maxMarks: number; questionsCount: number; passedCount: number }>();

    let totalMarks = 0;
    let totalObtained = 0;
    let correctCount = 0;
    let incorrectCount = 0;
    let overallStatus: ExecutionStatus = 'Accepted';

    for (const qRef of questionRefs) {
      const qId = String(qRef.questionId);
      const qMarks = Number(qRef.marks) || 0;
      const qNeg = assessment.allowNegativeMarking ? Number(qRef.negativeMarks) || 0 : 0;
      totalMarks += qMarks;

      const [pubSnap, secSnap] = await Promise.all([
        adminDb.collection('codingQuestions').doc(qId).get(),
        adminDb.collection('codingQuestionSecrets').doc(qId).get(),
      ]);

      if (!pubSnap.exists) continue;
      const question = pubSnap.data()!;
      const secret = secSnap.exists ? secSnap.data()! : {};
      const answer = answers[qId] || { questionId: qId };
      const topic = String(question.topic || 'General');

      const isCodeType = ['programming', 'real_world', 'complete_code'].includes(question.type);
      let evaluation: QuestionSubmissionEvaluation;

      if (isCodeType) {
        const publicTests: TestCase[] = Array.isArray(question.publicTestCases) ? question.publicTestCases : [];
        const privateTests: TestCase[] = Array.isArray(secret.privateTestCases) ? secret.privateTestCases : [];
        const allTests = [
          ...publicTests.map((t) => ({ ...t, isHidden: false })),
          ...privateTests.map((t) => ({ ...t, isHidden: true })),
        ];

        const submittedCode = answer.code || '';
        const testCaseResults: TestCaseExecutionResult[] = [];
        let passedCount = 0;
        let hiddenPassed = 0;
        let hiddenTotal = privateTests.length;
        let qStatus: ExecutionStatus = submittedCode.trim() ? 'Accepted' : 'Wrong Answer';
        let execTimeMs = 0;
        let peakMemKb = 0;
        let errorMessage = '';

        if (!submittedCode.trim()) {
          qStatus = 'Wrong Answer';
          errorMessage = 'No code submitted.';
        } else if (!adapter.configured) {
          qStatus = 'Internal Error';
          errorMessage = 'Python execution engine is not configured; submission saved for manual review.';
        } else if (allTests.length === 0) {
          const single = await adapter.execute({
            code: submittedCode,
            stdin: '',
            timeLimitSeconds: Number(question.timeLimitSeconds) || 3,
            memoryLimitMb: Number(question.memoryLimitMb) || 128,
          });
          qStatus = single.status;
          execTimeMs = single.executionTimeMs || 0;
          peakMemKb = single.memoryKb || 0;
          errorMessage = single.stderr || single.compileOutput;
          if (single.status === 'Accepted') passedCount = 1;
        } else {
          for (const tc of allTests) {
            const run = await adapter.execute({
              code: submittedCode,
              stdin: tc.input || '',
              expectedOutput: tc.expectedOutput || '',
              timeLimitSeconds: Number(question.timeLimitSeconds) || 3,
              memoryLimitMb: Number(question.memoryLimitMb) || 128,
            });
            const passed = run.status === 'Accepted';
            if (passed) {
              passedCount++;
              if (tc.isHidden) hiddenPassed++;
            } else if (qStatus === 'Accepted') {
              qStatus = run.status;
              errorMessage = run.stderr || run.compileOutput || '';
            }
            if (run.executionTimeMs) execTimeMs += run.executionTimeMs;
            if (run.memoryKb && run.memoryKb > peakMemKb) peakMemKb = run.memoryKb;

            // Never leak hidden test inputs, expected outputs, or actual outputs!
            testCaseResults.push({
              testCaseId: tc.id,
              isHidden: Boolean(tc.isHidden),
              passed,
              status: run.status,
              ...(tc.isHidden
                ? {}
                : {
                    input: tc.input,
                    expectedOutput: tc.expectedOutput,
                    actualOutput: run.stdout,
                  }),
              stderr: tc.isHidden ? undefined : run.stderr || run.compileOutput || undefined,
              executionTimeMs: run.executionTimeMs,
              memoryKb: run.memoryKb,
            });
          }
        }

        const totalTests = allTests.length;
        const marksObtained =
          totalTests > 0
            ? Math.round((qMarks * (passedCount / totalTests)) * 100) / 100
            : qStatus === 'Accepted'
            ? qMarks
            : 0;

        const isCorrect = qStatus === 'Accepted' && (totalTests === 0 || passedCount === totalTests);
        evaluation = {
          questionId: qId,
          questionTitle: String(question.title || 'Untitled Question'),
          questionType: question.type,
          topic,
          maxMarks: qMarks,
          marksObtained,
          status: qStatus,
          isCorrect,
          submittedCode,
          testCasesPassed: passedCount,
          testCasesTotal: totalTests,
          hiddenPassed,
          hiddenTotal,
          testCaseResults,
          executionTimeMs: execTimeMs || undefined,
          memoryKb: peakMemKb || undefined,
          errorMessage: errorMessage || undefined,
        };
      } else if (question.type === 'predict_output') {
        const expected = normalizeOutput(secret.expectedOutput || '');
        const actual = normalizeOutput(answer.predictedOutput || '');
        const isCorrect = Boolean(expected) && actual === expected;
        const attempted = Boolean(actual);
        const marksObtained = isCorrect ? qMarks : attempted ? Math.max(0, -qNeg) : 0;

        evaluation = {
          questionId: qId,
          questionTitle: String(question.title || 'Untitled Question'),
          questionType: question.type,
          topic,
          maxMarks: qMarks,
          marksObtained: isCorrect ? qMarks : attempted && qNeg > 0 ? -qNeg : 0,
          status: isCorrect ? 'Accepted' : 'Wrong Answer',
          isCorrect,
          predictedOutput: answer.predictedOutput || '',
          testCasesPassed: isCorrect ? 1 : 0,
          testCasesTotal: 1,
          hiddenPassed: 0,
          hiddenTotal: 0,
          testCaseResults: [],
        };
        void marksObtained;
      } else {
        // mcq or find_error (option-based)
        const expectedOption = String(secret.correctOptionId || '');
        const selected = String(answer.selectedOptionId || '');
        const isCorrect = Boolean(expectedOption) && selected === expectedOption;
        const attempted = Boolean(selected);

        evaluation = {
          questionId: qId,
          questionTitle: String(question.title || 'Untitled Question'),
          questionType: question.type,
          topic,
          maxMarks: qMarks,
          marksObtained: isCorrect ? qMarks : attempted && qNeg > 0 ? -qNeg : 0,
          status: isCorrect ? 'Accepted' : 'Wrong Answer',
          isCorrect,
          selectedOptionId: selected,
          testCasesPassed: isCorrect ? 1 : 0,
          testCasesTotal: 1,
          hiddenPassed: 0,
          hiddenTotal: 0,
          testCaseResults: [],
        };
      }

      evaluations.push(evaluation);
      totalObtained += evaluation.marksObtained;
      if (evaluation.isCorrect) correctCount++;
      else incorrectCount++;
      if (!evaluation.isCorrect && overallStatus === 'Accepted') {
        overallStatus = evaluation.status;
      }

      const prevTopic = topicMap.get(topic) || {
        marksObtained: 0,
        maxMarks: 0,
        questionsCount: 0,
        passedCount: 0,
      };
      prevTopic.marksObtained += Math.max(0, evaluation.marksObtained);
      prevTopic.maxMarks += evaluation.maxMarks;
      prevTopic.questionsCount += 1;
      if (evaluation.isCorrect) prevTopic.passedCount += 1;
      topicMap.set(topic, prevTopic);
    }

    const finalScore = Math.max(0, Math.round(totalObtained * 100) / 100);
    const percentage = totalMarks > 0 ? Math.round((finalScore / totalMarks) * 1000) / 10 : 0;
    const passingMarks = Number(assessment.passingMarks) || 0;
    const passed = finalScore >= passingMarks;

    const topicPerformance: TopicPerformance[] = Array.from(topicMap.entries()).map(
      ([topic, stats]) => ({
        topic,
        marksObtained: Math.round(stats.marksObtained * 100) / 100,
        maxMarks: stats.maxMarks,
        percentage: stats.maxMarks > 0 ? Math.round((stats.marksObtained / stats.maxMarks) * 1000) / 10 : 0,
        questionsCount: stats.questionsCount,
        passedCount: stats.passedCount,
      })
    );

    const evaluationMode = adapter.configured ? 'server_authoritative' : 'manual_review';

    const submissionDoc = {
      attemptId,
      assessmentId: attempt.assessmentId,
      assessmentTitle: String(assessment.title || 'Coding Assessment'),
      userId: attempt.userId,
      userName: attempt.userName || user.name,
      userEmail: attempt.userEmail || user.email,
      attemptNumber: attempt.attemptNumber || 1,
      evaluations,
      totalMarks,
      marksObtained: finalScore,
      percentage,
      passed,
      overallStatus,
      submittedAt: Timestamp.fromMillis(nowMs),
      evaluatedAt: FieldValue.serverTimestamp(),
      evaluationMode,
    };

    const submissionRef = await adminDb.collection('assessmentSubmissions').add(submissionDoc);

    const released = Boolean(assessment.autoReleaseResults) && evaluationMode === 'server_authoritative';

    const resultDoc: Record<string, any> = {
      submissionId: submissionRef.id,
      attemptId,
      assessmentId: attempt.assessmentId,
      assessmentTitle: String(assessment.title || 'Coding Assessment'),
      userId: attempt.userId,
      userName: attempt.userName || user.name,
      userEmail: attempt.userEmail || user.email,
      submittedAt: Timestamp.fromMillis(nowMs),
      totalMarks,
      marksObtained: finalScore,
      percentage,
      passed,
      correctCount,
      incorrectCount,
      topicPerformance,
      questionResults: evaluations.map((ev) => ({
        questionId: ev.questionId,
        questionTitle: ev.questionTitle,
        questionType: ev.questionType,
        topic: ev.topic,
        marksObtained: ev.marksObtained,
        maxMarks: ev.maxMarks,
        status: ev.status,
        testCasesPassed: ev.testCasesPassed,
        testCasesTotal: ev.testCasesTotal,
        executionTimeMs: ev.executionTimeMs,
        memoryKb: ev.memoryKb,
        submittedCode: ev.submittedCode,
        errorMessage: ev.errorMessage,
      })),
      released,
      ...(released
        ? {
            releasedBy: 'system',
            releasedAt: FieldValue.serverTimestamp(),
          }
        : {}),
      createdAt: FieldValue.serverTimestamp(),
    };

    const resultRef = await adminDb.collection('assessmentResults').add(resultDoc);

    // Issue certificate ONLY when explicitly enabled, passed, and meets configured min %
    let certificateId: string | undefined;
    const minCertPct = Number(assessment.certificateMinPercentage ?? 60);
    if (
      released &&
      assessment.enableCertificate &&
      passed &&
      percentage >= minCertPct
    ) {
      certificateId = generateCertId();
      const origin = (process.env.VITE_PUBLIC_SITE_URL || 'https://sricoresolution.vercel.app').replace(/\/+$/, '');
      await adminDb.collection('assessmentCertificates').doc(certificateId).set({
        certificateId,
        resultId: resultRef.id,
        assessmentId: attempt.assessmentId,
        assessmentTitle: String(assessment.title || 'Coding Assessment'),
        userId: attempt.userId,
        studentName: attempt.userName || user.name,
        studentEmail: attempt.userEmail || user.email,
        score: finalScore,
        totalMarks,
        percentage,
        completionDate: Timestamp.fromMillis(nowMs),
        companyName: 'Sri Core Solutions',
        signerName: assessment.certificateSignerName || 'Authorized Signatory',
        signerTitle: assessment.certificateSignerTitle || 'Director, Sri Core Solutions',
        verificationUrl: `${origin}/verify-certificate/${certificateId}`,
        status: 'valid',
        issuedBy: 'system',
        issuedAt: FieldValue.serverTimestamp(),
      });
      await resultRef.update({ certificateId });
    }

    await attemptRef.update({
      status: 'evaluated',
      totalMarks,
      scoreObtained: finalScore,
      percentage,
      passed,
    });

    await adminDb.collection('assessmentAuditLogs').add({
      action: 'ATTEMPT_SUBMITTED_EVALUATED',
      performedBy: user.uid,
      performedByEmail: user.email,
      performedByRole: user.role,
      resourceType: 'submission',
      resourceId: submissionRef.id,
      details: `Evaluated attempt ${attemptId}: ${finalScore}/${totalMarks} (${percentage}%) - ${passed ? 'PASS' : 'FAIL'}`,
      timestamp: FieldValue.serverTimestamp(),
    });

    return res.status(200).json({
      submissionId: submissionRef.id,
      resultId: resultRef.id,
      released,
      evaluationMode,
      message: released
        ? 'Assessment submitted and evaluated successfully.'
        : 'Assessment submitted. Results will be visible once released by your evaluator.',
      ...(released
        ? {
            totalMarks,
            marksObtained: finalScore,
            percentage,
            passed,
            correctCount,
            incorrectCount,
            certificateId,
          }
        : {}),
    });
  } catch (err: any) {
    console.error('Submission evaluation error:', err);
    return res.status(500).json({ error: 'Failed to evaluate assessment submission.' });
  }
}

export async function verifyCertificateHandler(req: Request, res: Response) {
  const certId = String(req.query.id || '').trim().toUpperCase();
  if (!certId) {
    return res.status(400).json({ error: 'Certificate ID is required.' });
  }

  if (!isAdminSdkConfigured()) {
    return res.status(503).json({
      error: 'Certificate verification API requires Firebase Admin SDK. Use client verification page.',
    });
  }

  try {
    const adminDb = getAdminDb()!;
    const snap = await adminDb.collection('assessmentCertificates').doc(certId).get();
    if (!snap.exists) {
      return res.status(404).json({ valid: false, error: 'Certificate not found.' });
    }
    const data = snap.data()!;
    return res.status(200).json({
      valid: data.status === 'valid',
      certificate: {
        certificateId: data.certificateId,
        studentName: data.studentName,
        assessmentTitle: data.assessmentTitle,
        score: data.score,
        totalMarks: data.totalMarks,
        percentage: data.percentage,
        completionDate: toMillis(data.completionDate),
        companyName: data.companyName,
        signerName: data.signerName,
        signerTitle: data.signerTitle,
        status: data.status,
      },
    });
  } catch (err) {
    console.error('Certificate verify error:', err);
    return res.status(500).json({ error: 'Failed to verify certificate.' });
  }
}
