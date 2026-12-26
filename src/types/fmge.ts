export type SubjectPhase = 'Pre-Clinical' | 'Para-Clinical' | 'Clinical';

export type QuestionDifficulty = 'Easy' | 'Medium' | 'Hard';

export type DifficultyCounts = Record<QuestionDifficulty, number>;

export interface McqQuestion {
  id: string;
  subjectId: string;
  subject?: string;
  question: string;
  options: string[];
  correctIndex: number;
  correctAnswerLetter?: 'a' | 'b' | 'c' | 'd' | 'e';
  correctAnswerText?: string;
  explanation: string;
  otherOptionsExplained?: Record<string, string>;
  clinicalCorrelation?: string;
  correlationTable?: string;
  reference?: string;
  hasImage?: boolean;
  imageUrl?: string;
  imageUrls?: string[];
  explanationImageUrls?: string[];
  note?: string;
  topic?: string;
  difficulty?: QuestionDifficulty;
  yearTag?: string;
  rating?: number;
  ratingCount?: number;
}

export interface SubjectSummary {
  id: string;
  name: string;
  shortName: string;
  phase: SubjectPhase;
  weightageMarks: number;
  iconKey: string;
  description: string;
  questionCount: number;
  difficultyCounts?: DifficultyCounts;
  topics?: string[];
}

export type StudyMode = 'tutor' | 'submit' | 'exam';

export interface UserAnswerRecord {
  selectedIndex: number;
  isCorrect: boolean;
  answeredAt: number;
}

export interface MistakeRecord {
  questionId: string;
  subjectId: string;
  topic?: string;
  difficulty?: QuestionDifficulty;
  missCount: number;
  reworkSuccessCount: number;
  mastered: boolean;
  lastMissedAt: number;
  lastReviewedAt: number;
  nextReviewAt: number;
}

export interface AttemptSubjectStats {
  attempted: number;
  correct: number;
  incorrect: number;
  earnedRightWeight: number;
  wrongPenaltyWeight: number;
  attemptedWeight: number;
}

export interface AttemptTopicStats extends AttemptSubjectStats {
  subjectId: string;
  topic: string;
}

export interface SessionHistoryEntry {
  id: string;
  title: string;
  completedAt: number;
  attempted: number;
  correct: number;
  incorrect: number;
  totalInSet: number;
  elapsedSeconds: number;
  accuracy: number;
  earnedRightWeight?: number;
  wrongPenaltyWeight?: number;
  attemptedWeight?: number;
  byDifficulty?: Record<QuestionDifficulty, { attempted: number; correct: number; incorrect: number }>;
  bySubject?: Record<string, AttemptSubjectStats>;
  byTopic?: AttemptTopicStats[];
}

export interface StudyProgressState {
  answersByQuestionId: Record<string, UserAnswerRecord>;
  bookmarkedIds: string[];
  flaggedIds: string[];
  lastSubjectId: string | null;
  ratingsByQuestionId: Record<string, number>;
  mistakesByQuestionId: Record<string, MistakeRecord>;
  notesByQuestionId: Record<string, string>;
  sessionHistory: SessionHistoryEntry[];
  dailyActivityByDate: Record<string, number>;
  dailyGoal: number;
}

export type PriorityFocusMode =
  | 'adaptive_smart'
  | 'mistakes_only'
  | 'mistakes_random_mix'
  | 'weak_topics_first'
  | 'unseen_first'
  | 'top_rated'
  | 'custom_priority';

export interface PriorityBuilderConfig {
  focusMode: PriorityFocusMode;
  subjectIds: string[];
  topics: string[];
  difficulties: QuestionDifficulty[];
  imageOnly: boolean;
  includeReworkedMistakes: boolean;
  shuffle: boolean;
  questionLimit: number;
}

export interface ImportPayload {
  subjectId?: string;
  mode: 'append' | 'replace';
  questions: unknown[];
}

export interface ImportResult {
  subjectId: string;
  subjectName: string;
  importedCount: number;
  totalCount: number;
  skippedCount: number;
  warnings: string[];
}
