import { z } from 'zod';

export const ASSIGNMENT_STATUSES = [
  'PENDING',
  'IN_PROGRESS',
  'SUBMITTED',
  'REVIEWING',
  'PASSED',
  'NEEDS_REVISION',
] as const;

export type AssignmentStatus = (typeof ASSIGNMENT_STATUSES)[number];

export const ALLOWED_ASSIGNMENT_TRANSITIONS: Record<AssignmentStatus, AssignmentStatus[]> = {
  PENDING: ['IN_PROGRESS'],
  IN_PROGRESS: ['SUBMITTED', 'PENDING'],
  SUBMITTED: ['REVIEWING', 'IN_PROGRESS'],
  REVIEWING: ['PASSED', 'NEEDS_REVISION'],
  NEEDS_REVISION: ['IN_PROGRESS', 'SUBMITTED'],
  PASSED: [],
};

export function canTransitionAssignment(from: AssignmentStatus, to: AssignmentStatus): boolean {
  return ALLOWED_ASSIGNMENT_TRANSITIONS[from].includes(to);
}

export const AgentKeySchema = z.enum([
  'master_mentor',
  'csharp_teacher',
  'algorithm_coach',
  'code_reviewer',
  'software_architect',
  'github_manager',
  'discipline_coach',
  'motivation_agent',
  'project_idea_generator',
  'career_coach',
  'examination_agent',
  'learning_memory',
]);

export type AgentKey = z.infer<typeof AgentKeySchema>;

export interface AgentDefinition {
  key: AgentKey;
  name: string;
  nameUz: string;
  role: string;
  roleUz: string;
  modelTier: 'fast' | 'reasoning';
  allowedTools: string[];
  systemInstruction: string;
}

export const BloomLevelSchema = z.enum([
  'remember',
  'understand',
  'apply',
  'analyze',
  'evaluate',
  'create',
]);

export const OrchestrateRequestSchema = z.object({
  message: z.string().min(1).max(12000),
  preferredAgent: AgentKeySchema.optional(),
  channel: z.enum(['web', 'telegram']).default('web'),
  language: z.enum(['uz', 'en']).default('uz'),
  memoryContext: z.array(z.string().max(500)).max(12).optional(),
  lessonContext: z.string().max(3000).optional(),
  masteryPercent: z.number().min(0).max(100).optional(),
  hintLevel: z.number().int().min(0).max(3).optional(),
  bloomLevel: BloomLevelSchema.optional(),
  strictMode: z.boolean().optional(),
  extractMemory: z.boolean().optional(),
});

export const CodeReviewRequestSchema = z.object({
  code: z.string().min(1).max(30000),
  language: z.enum(['uz', 'en']).default('uz'),
  assignmentTitle: z.string().max(200).optional(),
  assignmentPrompt: z.string().max(3000).optional(),
  source: z.enum(['web', 'telegram', 'github']).default('web'),
  reviewMode: z.enum(['hint', 'final']).default('hint'),
  attemptNumber: z.number().int().min(1).max(50).default(1),
});

export const FeynmanRequestSchema = z.object({
  day: z.number().int().min(1).max(150).default(1),
  concept: z.string().min(2).max(200),
  referenceTheory: z.string().max(3000).optional(),
  studentExplanation: z.string().min(10).max(5000),
  language: z.enum(['uz', 'en']).default('uz'),
});

export const InterviewTrackSchema = z.enum([
  'csharp_clr',
  'aspnet_ef',
  'sql_postgres',
  'solid_arch',
  'algorithms',
  'system_design',
]);

export const InterviewStepRequestSchema = z.object({
  action: z.enum(['start', 'answer']),
  track: InterviewTrackSchema,
  difficulty: z.enum(['junior', 'middle']).default('junior'),
  language: z.enum(['uz', 'en']).default('uz'),
  history: z
    .array(
      z.object({
        question: z.string().max(2000),
        answer: z.string().max(4000),
        score: z.number().min(0).max(100).optional(),
      }),
    )
    .max(6)
    .default([]),
  currentQuestion: z.string().max(2000).optional(),
  studentAnswer: z.string().max(4000).optional(),
});

export const CareerAuditRequestSchema = z.object({
  auditType: z.enum(['cv_match', 'github_readme']),
  targetTitle: z.string().min(2).max(200),
  inputText: z.string().min(20).max(20000),
  knownSkills: z.array(z.string().max(120)).max(40).default([]),
  completedDays: z.number().int().min(0).max(150).default(0),
  language: z.enum(['uz', 'en']).default('uz'),
});

export const TelegramSendSchema = z.object({
  message: z.string().min(1).max(4000),
  parseMode: z.enum(['Markdown', 'MarkdownV2', 'HTML']).optional(),
});

export const GithubSyncSchema = z.object({
  username: z.string().min(1).max(64).regex(/^[a-zA-Z0-9-]+$/).default('anvarjon022'),
});

export const JobSearchSchema = z.object({
  query: z.string().max(120).default('backend'),
  location: z.enum(['Tashkent', 'Fergana', 'Remote', 'All']).default('All'),
});

export interface AutoMemoryUpdate {
  mistakes: Array<{ topic: string; summary: string; severity: 'low' | 'medium' | 'high' }>;
  achievements: string[];
  flashcards: Array<{ topic: string; front: string; back: string }>;
}

export interface StructuredCodeReview {
  score: number;
  reviewMode: 'hint' | 'final';
  masteryThreshold: number;
  analysisMode: 'static_ai' | 'isolated_sandbox';
  sandboxNote: string;
  verdict: 'PASSED' | 'NEEDS_REVISION';
  strengths: string[];
  criticalErrors: string[];
  improvements: string[];
  hints: string[];
  requiredCorrections: string[];
  nextAssignment: string;
  complexityAnalysis: string;
  securityNotes: string;
  laravelComparison: string;
  improvedCode: string;
  changeExplanations: string[];
  estimatedTokens: number;
  model: string;
}

export interface FeynmanGradeResult {
  score: number;
  passed: boolean;
  masteryThreshold: number;
  clarityFeedback: string;
  missingLinks: string[];
  jargonWarnings: string[];
  socraticFollowUp: string;
  flashcardSuggestion?: { topic: string; front: string; back: string };
  estimatedTokens: number;
  model: string;
}

export interface InterviewStepResult {
  completed: boolean;
  nextQuestion?: string;
  nextDifficulty: 'junior' | 'middle';
  questionFeedback?: {
    score: number;
    strengths: string[];
    gaps: string[];
    idealAngle: string;
  };
  finalReport?: {
    overallScore: number;
    accuracy: number;
    depth: number;
    tradeoffs: number;
    communication: number;
    verdict: 'READY' | 'ALMOST_READY' | 'NEEDS_PRACTICE';
    summary: string;
    weakAreas: string[];
    flashcards: Array<{ topic: string; front: string; back: string }>;
  };
  estimatedTokens: number;
  model: string;
}

export interface CareerAuditResult {
  auditType: 'cv_match' | 'github_readme';
  matchPercent: number;
  strengths: string[];
  missingSkills: string[];
  mappedDays: string[];
  actionableFixes: string[];
  generatedMarkdown: string;
  estimatedTokens: number;
  model: string;
}
