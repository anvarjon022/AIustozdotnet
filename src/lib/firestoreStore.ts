import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  runTransaction,
  setDoc,
  updateDoc,
  deleteDoc,
  where,
  writeBatch,
  increment,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  DEFAULT_SCHEDULE_BLOCKS,
  INTENSIVE_21_DAYS,
  LONG_TERM_MODULES,
  PORTFOLIO_PROJECTS,
} from '../data/curriculum';

export interface WorkspaceSnapshot {
  initialized: boolean;
  preferences: {
    uiLanguage: 'en' | 'uz';
    theme: 'dark' | 'light';
    strictMode: boolean;
    paused: boolean;
    quietHoursStart: string;
    quietHoursEnd: string;
    dailyTokenBudget: number;
  };
  lessons: Array<Record<string, any>>;
  lessonProgress: Array<Record<string, any>>;
  dailyPlans: Array<Record<string, any>>;
  assignments: Array<Record<string, any>>;
  codeReviews: Array<Record<string, any>>;
  examResults: Array<Record<string, any>>;
  skillMastery: Array<Record<string, any>>;
  githubProjects: Array<Record<string, any>>;
  projectMilestones: Array<Record<string, any>>;
  focusSessions: Array<Record<string, any>>;
  aiMemories: Array<Record<string, any>>;
  agentExecutions: Array<Record<string, any>>;
  projectIdeas: Array<Record<string, any>>;
  notificationJobs: Array<Record<string, any>>;
  apiUsage: Array<Record<string, any>>;
  auditLogs: Array<Record<string, any>>;
  jobVacancies: Array<Record<string, any>>;
  motivationHistory: Array<Record<string, any>>;
  dailyReports: Array<Record<string, any>>;
  flashcards: Array<Record<string, any>>;
  mockInterviews: Array<Record<string, any>>;
  feynmanChecks: Array<Record<string, any>>;
  misconceptions: Array<Record<string, any>>;
  activityDays: Array<Record<string, any>>;
  careerAudits: Array<Record<string, any>>;
}

function nowIso(): string {
  return new Date().toISOString();
}

export function getTashkentDateKey(date = new Date()): string {
  return date.toLocaleDateString('en-CA', { timeZone: 'Asia/Tashkent' });
}

function todayKey(): string {
  return getTashkentDateKey();
}

async function listOwnerCollection(colName: string, ownerId: string, maxDocs = 100) {
  try {
    const q = query(
      collection(db, colName),
      where('ownerId', '==', ownerId),
      limit(maxDocs),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, colName);
  }
}

export async function ensureUserProfile(user: {
  uid: string;
  displayName?: string | null;
  email?: string | null;
  emailVerified?: boolean;
}) {
  const ref = doc(db, 'users', user.uid);
  try {
    const existing = await getDoc(ref);
    if (!existing.exists()) {
      const role =
        user.email === 'ciscouzbekistan@gmail.com' && user.emailVerified === true
          ? 'owner'
          : 'learner';
      await setDoc(ref, {
        ownerId: user.uid,
        displayName: (user.displayName || 'Anvarjon Olimjonov').slice(0, 120),
        email: (user.email || '').slice(0, 200),
        role,
        timezone: 'Asia/Tashkent',
        primaryLanguage: 'uz',
        githubUsername: 'anvarjon022',
        initialized: false,
        createdAt: nowIso(),
        updatedAt: nowIso(),
      });
      return { initialized: false, role };
    }
    const data = existing.data();
    return { initialized: Boolean(data.initialized), role: data.role || 'learner' };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}`);
  }
}

export async function initializeOwnerWorkspace(ownerId: string): Promise<void> {
  const batch = writeBatch(db);
  const ts = nowIso();

  // Preferences
  batch.set(doc(db, 'userPreferences', `${ownerId}_prefs`), {
    ownerId,
    uiLanguage: 'en',
    theme: 'dark',
    strictMode: true,
    paused: false,
    quietHoursStart: '23:00',
    quietHoursEnd: '07:00',
    dailyTokenBudget: 250000,
    updatedAt: ts,
  });

  // Learning paths
  batch.set(doc(db, 'learningPaths', `${ownerId}_path_21`), {
    ownerId,
    title: '21-Day Intensive C# & .NET Foundations',
    titleUz: '21 kunlik intensiv C# va .NET asoslari',
    durationDays: 21,
    status: 'ACTIVE',
    description: 'Zero-gap foundational track covering CLR, memory, collections, Big O, algorithms, OOP, exceptions, file I/O, and unit testing.',
  });
  batch.set(doc(db, 'learningPaths', `${ownerId}_path_150`), {
    ownerId,
    title: '120–150 Day Backend Engineer Track',
    titleUz: '120–150 kunlik .NET Backend Engineer dasturi',
    durationDays: 150,
    status: 'PLANNED',
    description: 'ASP.NET Core, EF Core, PostgreSQL, LINQ, async/await, Auth, SOLID, Clean Architecture, Redis, Docker, CI/CD, and System Design.',
  });

  // Modules
  for (const mod of LONG_TERM_MODULES) {
    batch.set(doc(db, 'curriculumModules', `${ownerId}_${mod.id}`), {
      ownerId,
      pathId: `${ownerId}_path_150`,
      title: mod.title,
      order: mod.order,
      summary: `${mod.daysRange}: ${mod.summary}`,
    });
  }

  // 21-day lessons + progress (Day 1 available, Days 2-21 prerequisite-locked!)
  for (const lesson of INTENSIVE_21_DAYS) {
    const lessonDocId = `${ownerId}_${lesson.id}`;
    batch.set(doc(db, 'lessons', lessonDocId), {
      ownerId,
      day: lesson.day,
      pathId: `${ownerId}_path_21`,
      moduleId: lesson.moduleId,
      title: lesson.title,
      titleUz: lesson.titleUz,
      prerequisiteLessonId: lesson.prerequisiteLessonId ? `${ownerId}_${lesson.prerequisiteLessonId}` : '',
      difficulty: lesson.difficulty,
      docsUrl: lesson.docsUrl,
      estimatedMinutes: lesson.estimatedMinutes,
      theory: lesson.theory,
      analogy: lesson.analogy,
      csharpExample: lesson.csharpExample,
      laravelComparison: lesson.laravelComparison,
      exercise: lesson.exercise,
      commonMistakes: lesson.commonMistakes,
      interviewQuestion: lesson.interviewQuestion,
      quizQuestion: lesson.quizQuestion,
      quizAnswerHint: lesson.quizAnswerHint,
    });

    batch.set(doc(db, 'lessonProgress', `${ownerId}_prog_${lesson.id}`), {
      ownerId,
      lessonId: lessonDocId,
      day: lesson.day,
      status: lesson.day === 1 ? 'AVAILABLE' : 'LOCKED',
      quizScore: 0,
      attempts: 0,
      updatedAt: ts,
    });
  }

  // Starter assignment for Day 1 (real task, not fake completion!)
  batch.set(doc(db, 'assignments', `${ownerId}_assign_day01`), {
    ownerId,
    lessonId: `${ownerId}_day-01`,
    day: 1,
    title: 'Day 1: Print .NET Runtime & System Info CLI',
    prompt: INTENSIVE_21_DAYS[0].exercise,
    status: 'PENDING',
    dueDate: todayKey(),
    score: 0,
    attempts: 0,
    updatedAt: ts,
  });

  // Daily schedule (Asia/Tashkent 08:00-22:00)
  for (const block of DEFAULT_SCHEDULE_BLOCKS) {
    batch.set(doc(db, 'dailyPlans', `${ownerId}_${block.id}`), {
      ownerId,
      time: block.time,
      title: block.title,
      titleUz: block.titleUz,
      category: block.category,
      enabled: true,
      order: block.order,
    });
  }

  // 5 Core portfolio projects + milestones
  for (const proj of PORTFOLIO_PROJECTS) {
    const pid = `${ownerId}_${proj.id}`;
    batch.set(doc(db, 'githubProjects', pid), {
      ownerId,
      name: proj.name,
      description: proj.description,
      repoUrl: `https://github.com/anvarjon022/${proj.name}`,
      isPortfolioTarget: true,
      status: 'PLANNED',
    });
    proj.milestones.forEach((m, idx) => {
      batch.set(doc(db, 'projectMilestones', `${pid}_m${idx + 1}`), {
        ownerId,
        projectId: pid,
        title: m,
        completed: false,
        order: idx + 1,
      });
    });
  }

  // Read-only GitHub connection placeholder
  batch.set(doc(db, 'githubConnections', `${ownerId}_gh`), {
    ownerId,
    username: 'anvarjon022',
    permissionMode: 'read_only',
    lastSyncedAt: ts,
  });

  // Initial skill mastery baseline (all 0 until real evidence is earned!)
  const skills = ['C# Fundamentals', 'Memory & CLR', 'Collections & LINQ', 'Algorithms & Big O', 'OOP & SOLID', 'Testing & Clean Code'];
  skills.forEach((skill, i) => {
    batch.set(doc(db, 'skillMastery', `${ownerId}_skill_${i + 1}`), {
      ownerId,
      skill,
      score: 0,
      evidenceCount: 0,
    });
  });

  // Mark user initialized
  batch.update(doc(db, 'users', ownerId), {
    initialized: true,
    updatedAt: ts,
  });

  // Audit log entry
  batch.set(doc(db, 'auditLogs', `${ownerId}_init_${Date.now()}`), {
    ownerId,
    action: 'WORKSPACE_INITIALIZED',
    actor: ownerId,
    details: 'Initialized 21-day curriculum, long-term roadmap, 5 portfolio project roadmaps, and Asia/Tashkent schedule.',
    createdAt: ts,
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'workspace_init_batch');
  }
}

export async function loadWorkspaceSnapshot(ownerId: string): Promise<WorkspaceSnapshot> {
  const userDoc = await getDoc(doc(db, 'users', ownerId)).catch((e) =>
    handleFirestoreError(e, OperationType.GET, `users/${ownerId}`),
  );
  const initialized = Boolean(userDoc.exists() && userDoc.data().initialized);

  const defaultPrefs = {
    uiLanguage: 'en' as const,
    theme: 'dark' as const,
    strictMode: true,
    paused: false,
    quietHoursStart: '23:00',
    quietHoursEnd: '07:00',
    dailyTokenBudget: 250000,
  };

  if (!initialized) {
    return {
      initialized: false,
      preferences: defaultPrefs,
      lessons: [],
      lessonProgress: [],
      dailyPlans: [],
      assignments: [],
      codeReviews: [],
      examResults: [],
      skillMastery: [],
      githubProjects: [],
      projectMilestones: [],
      focusSessions: [],
      aiMemories: [],
      agentExecutions: [],
      projectIdeas: [],
      notificationJobs: [],
      apiUsage: [],
      auditLogs: [],
      jobVacancies: [],
      motivationHistory: [],
      dailyReports: [],
      flashcards: [],
      mockInterviews: [],
      feynmanChecks: [],
      misconceptions: [],
      activityDays: [],
      careerAudits: [],
    };
  }

  const [
    prefsSnap,
    lessons,
    lessonProgress,
    dailyPlans,
    assignments,
    codeReviews,
    examResults,
    skillMastery,
    githubProjects,
    projectMilestones,
    focusSessions,
    aiMemories,
    agentExecutions,
    projectIdeas,
    notificationJobs,
    apiUsage,
    auditLogs,
    jobVacancies,
    motivationHistory,
    dailyReports,
    flashcards,
    mockInterviews,
    feynmanChecks,
    misconceptions,
    activityDays,
    careerAudits,
  ] = await Promise.all([
    getDoc(doc(db, 'userPreferences', `${ownerId}_prefs`)).catch(() => null),
    listOwnerCollection('lessons', ownerId, 30),
    listOwnerCollection('lessonProgress', ownerId, 30),
    listOwnerCollection('dailyPlans', ownerId, 30),
    listOwnerCollection('assignments', ownerId, 50),
    listOwnerCollection('codeReviews', ownerId, 40),
    listOwnerCollection('examResults', ownerId, 40),
    listOwnerCollection('skillMastery', ownerId, 20),
    listOwnerCollection('githubProjects', ownerId, 40),
    listOwnerCollection('projectMilestones', ownerId, 60),
    listOwnerCollection('focusSessions', ownerId, 40),
    listOwnerCollection('aiMemories', ownerId, 50),
    listOwnerCollection('agentExecutions', ownerId, 50),
    listOwnerCollection('projectIdeas', ownerId, 30),
    listOwnerCollection('notificationJobs', ownerId, 40),
    listOwnerCollection('apiUsage', ownerId, 40),
    listOwnerCollection('auditLogs', ownerId, 50),
    listOwnerCollection('jobVacancies', ownerId, 30),
    listOwnerCollection('motivationHistory', ownerId, 20),
    listOwnerCollection('dailyReports', ownerId, 20),
    listOwnerCollection('flashcards', ownerId, 150),
    listOwnerCollection('mockInterviews', ownerId, 30),
    listOwnerCollection('feynmanChecks', ownerId, 40),
    listOwnerCollection('misconceptions', ownerId, 60),
    listOwnerCollection('activityDays', ownerId, 160),
    listOwnerCollection('careerAudits', ownerId, 30),
  ]);

  const prefData = prefsSnap && prefsSnap.exists() ? prefsSnap.data() : {};
  return {
    initialized: true,
    preferences: {
      uiLanguage: prefData.uiLanguage === 'uz' ? 'uz' : 'en',
      theme: prefData.theme === 'light' ? 'light' : 'dark',
      strictMode: prefData.strictMode !== false,
      paused: Boolean(prefData.paused),
      quietHoursStart: String(prefData.quietHoursStart || '23:00'),
      quietHoursEnd: String(prefData.quietHoursEnd || '07:00'),
      dailyTokenBudget: Number(prefData.dailyTokenBudget || 250000),
    },
    lessons: lessons.sort((a: any, b: any) => (a.day || 0) - (b.day || 0)),
    lessonProgress: lessonProgress.sort((a: any, b: any) => (a.day || 0) - (b.day || 0)),
    dailyPlans: dailyPlans.sort((a: any, b: any) => (a.order || 0) - (b.order || 0)),
    assignments,
    codeReviews,
    examResults,
    skillMastery,
    githubProjects,
    projectMilestones: projectMilestones.sort((a: any, b: any) => (a.order || 0) - (b.order || 0)),
    focusSessions,
    aiMemories,
    agentExecutions,
    projectIdeas,
    notificationJobs,
    apiUsage,
    auditLogs,
    jobVacancies,
    motivationHistory,
    dailyReports,
    flashcards,
    mockInterviews,
    feynmanChecks,
    misconceptions,
    activityDays,
    careerAudits,
  };
}

export async function savePreferences(
  ownerId: string,
  patch: Partial<WorkspaceSnapshot['preferences']>,
) {
  const path = `userPreferences/${ownerId}_prefs`;
  try {
    await updateDoc(doc(db, 'userPreferences', `${ownerId}_prefs`), {
      ...patch,
      updatedAt: nowIso(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function recordApiUsageAndExecution(params: {
  ownerId: string;
  service: 'gemini' | 'telegram' | 'github' | 'jobs' | 'sandbox';
  agentKey?: string;
  model?: string;
  estimatedTokens?: number;
  latencyMs?: number;
  status?: 'OK' | 'ERROR';
}) {
  const dk = todayKey();
  const usageId = `${params.ownerId}_${params.service}_${dk}`;
  const usageRef = doc(db, 'apiUsage', usageId);
  try {
    const existing = await getDoc(usageRef);
    if (existing.exists()) {
      await updateDoc(usageRef, {
        requests: increment(1),
        estimatedTokens: increment(params.estimatedTokens || 0),
        updatedAt: nowIso(),
      });
    } else {
      await setDoc(usageRef, {
        ownerId: params.ownerId,
        service: params.service,
        dateKey: dk,
        requests: 1,
        estimatedTokens: params.estimatedTokens || 0,
        updatedAt: nowIso(),
      });
    }
    if (params.agentKey) {
      await setDoc(doc(db, 'agentExecutions', `${params.ownerId}_exec_${Date.now()}`), {
        ownerId: params.ownerId,
        agentKey: params.agentKey,
        model: params.model || 'gemini-helium',
        status: params.status || 'OK',
        estimatedTokens: params.estimatedTokens || 0,
        latencyMs: params.latencyMs || 0,
        createdAt: nowIso(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'apiUsage');
  }
}

export async function writeAuditLog(ownerId: string, action: string, details: string) {
  try {
    await setDoc(doc(db, 'auditLogs', `${ownerId}_audit_${Date.now()}`), {
      ownerId,
      action: action.slice(0, 120),
      actor: ownerId,
      details: details.slice(0, 1000),
      createdAt: nowIso(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, 'auditLogs');
  }
}

export async function transitionAssignmentTransactional(
  ownerId: string,
  assignmentId: string,
  nextStatus: 'PENDING' | 'IN_PROGRESS' | 'SUBMITTED' | 'REVIEWING' | 'PASSED' | 'NEEDS_REVISION',
  score?: number,
) {
  const ref = doc(db, 'assignments', assignmentId);
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) throw new Error('Assignment not found.');
      const data = snap.data();
      if (data.ownerId !== ownerId) throw new Error('Unauthorized.');
      if (data.status === 'PASSED') throw new Error('Completed assignment is locked.');
      tx.update(ref, {
        status: nextStatus,
        ...(typeof score === 'number' ? { score } : {}),
        attempts: nextStatus === 'SUBMITTED' ? (Number(data.attempts) || 0) + 1 : Number(data.attempts) || 0,
        updatedAt: nowIso(),
      });
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `assignments/${assignmentId}`);
  }
}

export async function unlockNextLessonWhenMastered(ownerId: string, currentDay: number, score: number) {
  const currentId = `${ownerId}_prog_day-${String(currentDay).padStart(2, '0')}`;
  const nextDay = currentDay + 1;
  const nextId = `${ownerId}_prog_day-${String(nextDay).padStart(2, '0')}`;

  try {
    await updateDoc(doc(db, 'lessonProgress', currentId), {
      status: score >= 85 ? 'MASTERED' : 'IN_PROGRESS',
      quizScore: score,
      attempts: increment(1),
      updatedAt: nowIso(),
    });

    if (score >= 85 && nextDay <= 21) {
      const nextSnap = await getDoc(doc(db, 'lessonProgress', nextId));
      if (nextSnap.exists() && nextSnap.data().status === 'LOCKED') {
        await updateDoc(doc(db, 'lessonProgress', nextId), {
          status: 'AVAILABLE',
          updatedAt: nowIso(),
        });
      }
      // Create assignment for next day if not yet created
      const assignId = `${ownerId}_assign_day${String(nextDay).padStart(2, '0')}`;
      const assignSnap = await getDoc(doc(db, 'assignments', assignId));
      const nextSeed = INTENSIVE_21_DAYS.find((d) => d.day === nextDay);
      if (!assignSnap.exists() && nextSeed) {
        await setDoc(doc(db, 'assignments', assignId), {
          ownerId,
          lessonId: `${ownerId}_${nextSeed.id}`,
          day: nextDay,
          title: `Day ${nextDay}: ${nextSeed.title}`,
          prompt: nextSeed.exercise,
          status: 'PENDING',
          dueDate: todayKey(),
          score: 0,
          attempts: 0,
          updatedAt: nowIso(),
        });
      }
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, 'lessonProgress');
  }
}

export async function saveCodeReviewResult(ownerId: string, code: string, review: any, assignmentId?: string) {
  const subId = `${ownerId}_sub_${Date.now()}`;
  const revId = `${ownerId}_rev_${Date.now()}`;
  const ts = nowIso();
  try {
    await setDoc(doc(db, 'submissions', subId), {
      ownerId,
      assignmentId: assignmentId || 'standalone',
      source: 'web',
      code: code.slice(0, 30000),
      notes: '',
      createdAt: ts,
    });
    await setDoc(doc(db, 'codeReviews', revId), {
      ownerId,
      submissionId: subId,
      score: review.score,
      analysisMode: review.analysisMode,
      verdict: review.verdict,
      summary: (review.sandboxNote + ' ' + (review.nextAssignment || '')).slice(0, 4000),
      strengths: review.strengths || [],
      criticalErrors: review.criticalErrors || [],
      improvements: review.improvements || [],
      hints: review.hints || [],
      complexityAnalysis: review.complexityAnalysis || '',
      securityNotes: review.securityNotes || '',
      createdAt: ts,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, 'codeReviews');
  }
}

export async function addMemoryEntry(
  ownerId: string,
  category: 'mistake' | 'gap' | 'achievement' | 'preference' | 'goal' | 'summary',
  content: string,
  importance = 3,
) {
  const id = `${ownerId}_mem_${Date.now()}`;
  try {
    await setDoc(doc(db, 'aiMemories', id), {
      ownerId,
      category,
      content: content.slice(0, 2000),
      importance,
      createdAt: nowIso(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, 'aiMemories');
  }
}

export async function deleteOwnerDoc(colName: string, docId: string) {
  try {
    await deleteDoc(doc(db, colName, docId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `${colName}/${docId}`);
  }
}

export async function updateOwnerDoc(colName: string, docId: string, patch: Record<string, any>) {
  try {
    await updateDoc(doc(db, colName, docId), {
      ...patch,
      updatedAt: nowIso(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `${colName}/${docId}`);
  }
}

export async function createOwnerDoc(colName: string, ownerId: string, docId: string, data: Record<string, any>) {
  try {
    await setDoc(doc(db, colName, docId), {
      ownerId,
      ...data,
      createdAt: nowIso(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `${colName}/${docId}`);
  }
}

export async function recordDailyActivity(
  ownerId: string,
  delta: {
    activeScore?: number;
    lessonsCompleted?: number;
    assignmentsPassed?: number;
    flashcardsReviewed?: number;
    feynmanAttempts?: number;
    interviewsCompleted?: number;
    focusMinutes?: number;
    codeReviews?: number;
  },
) {
  const dk = getTashkentDateKey();
  const docId = `${ownerId}_${dk}`;
  const ref = doc(db, 'activityDays', docId);
  try {
    const existing = await getDoc(ref);
    if (existing.exists()) {
      await updateDoc(ref, {
        activeScore: increment(delta.activeScore ?? 1),
        lessonsCompleted: increment(delta.lessonsCompleted ?? 0),
        assignmentsPassed: increment(delta.assignmentsPassed ?? 0),
        flashcardsReviewed: increment(delta.flashcardsReviewed ?? 0),
        feynmanAttempts: increment(delta.feynmanAttempts ?? 0),
        interviewsCompleted: increment(delta.interviewsCompleted ?? 0),
        focusMinutes: increment(delta.focusMinutes ?? 0),
        codeReviews: increment(delta.codeReviews ?? 0),
        updatedAt: nowIso(),
      });
    } else {
      await setDoc(ref, {
        ownerId,
        dateKey: dk,
        activeScore: delta.activeScore ?? 1,
        lessonsCompleted: delta.lessonsCompleted ?? 0,
        assignmentsPassed: delta.assignmentsPassed ?? 0,
        flashcardsReviewed: delta.flashcardsReviewed ?? 0,
        feynmanAttempts: delta.feynmanAttempts ?? 0,
        interviewsCompleted: delta.interviewsCompleted ?? 0,
        focusMinutes: delta.focusMinutes ?? 0,
        codeReviews: delta.codeReviews ?? 0,
        updatedAt: nowIso(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `activityDays/${docId}`);
  }
}

export async function createFlashcard(
  ownerId: string,
  card: {
    front: string;
    back: string;
    topic: string;
    sourceType: 'lesson' | 'code_review' | 'interview' | 'misconception' | 'manual';
  },
) {
  const id = `${ownerId}_card_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  try {
    await setDoc(doc(db, 'flashcards', id), {
      ownerId,
      front: card.front.slice(0, 1000),
      back: card.back.slice(0, 3000),
      topic: card.topic.slice(0, 120),
      sourceType: card.sourceType,
      easeFactor: 2.5,
      intervalDays: 0,
      repetitions: 0,
      lapses: 0,
      dueDate: getTashkentDateKey(),
      lastQuality: 0,
      createdAt: nowIso(),
      updatedAt: nowIso(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `flashcards/${id}`);
  }
}

export async function applyAutoMemoryUpdates(
  ownerId: string,
  updates: {
    mistakes?: Array<{ topic: string; summary: string; severity: 'low' | 'medium' | 'high' }>;
    achievements?: string[];
    flashcards?: Array<{ topic: string; front: string; back: string }>;
  },
  sourceChannel: 'web' | 'telegram' = 'web',
  sourceType: 'lesson' | 'code_review' | 'interview' | 'misconception' = 'misconception',
): Promise<number> {
  let savedCount = 0;
  const ts = nowIso();

  for (const m of updates.mistakes || []) {
    if (!m.summary) continue;
    const id = `${ownerId}_misc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    await createOwnerDoc('misconceptions', ownerId, id, {
      topic: m.topic.slice(0, 120),
      summary: m.summary.slice(0, 1000),
      severity: m.severity,
      status: 'ACTIVE',
      occurrences: 1,
      sourceChannel,
      lastSeenAt: ts,
    }).catch(() => undefined);
    await addMemoryEntry(ownerId, 'mistake', `[${m.topic}] ${m.summary}`, m.severity === 'high' ? 5 : 3).catch(() => undefined);
    savedCount += 1;
  }

  for (const ach of updates.achievements || []) {
    if (!ach) continue;
    await addMemoryEntry(ownerId, 'achievement', ach, 3).catch(() => undefined);
    savedCount += 1;
  }

  for (const c of updates.flashcards || []) {
    if (!c.front || !c.back) continue;
    await createFlashcard(ownerId, {
      topic: c.topic,
      front: c.front,
      back: c.back,
      sourceType,
    }).catch(() => undefined);
    savedCount += 1;
  }

  return savedCount;
}
