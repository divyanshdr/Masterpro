import { McqQuestion, MistakeRecord } from '../types/fmge.ts';
import { loadLadderSubjectDataset, LadderSubjectId } from './ladderBank.ts';
import { fetchStaticSubjects } from './localDataCache.ts';
import { getPastYearMockIdForQuestion, loadPastYearMockDataset } from './pastYearMocks.ts';
import { isCustomQuestionId } from './customModules.ts';

/**
 * Finds missed questions by downloading only the files that contain them,
 * instead of the whole main, mock and Ladder banks.
 */
export async function loadMissedPool(params: {
  records: MistakeRecord[];
  knownQuestions: McqQuestion[];
  customQuestions: McqQuestion[];
  loadFullBank: () => Promise<McqQuestion[]>;
  withFresh: boolean;
}): Promise<{ missed: McqQuestion[]; pool: McqQuestion[] }> {
  const { records, knownQuestions, customQuestions, loadFullBank, withFresh } = params;
  const byId = new Map<string, McqQuestion>();
  const add = (list: McqQuestion[]) => list.forEach((q) => byId.set(q.id, q));
  add(knownQuestions);
  add(customQuestions);

  const mainSubjects = new Set<string>();
  const ladderSubjects = new Set<string>();
  const mocks = new Set<NonNullable<ReturnType<typeof getPastYearMockIdForQuestion>>>();
  for (const r of records) {
    if (byId.has(r.questionId) || isCustomQuestionId(r.questionId)) continue;
    const mockId = getPastYearMockIdForQuestion({ id: r.questionId, subjectId: r.subjectId });
    if (mockId) mocks.add(mockId);
    else if (r.subjectId.startsWith('ladder-')) ladderSubjects.add(r.subjectId);
    else mainSubjects.add(r.subjectId);
  }
  // With no history yet, the mix still needs something fresh to draw from
  if (withFresh && records.length === 0 && byId.size === 0) {
    ['medicine', 'surgery', 'obg'].forEach((s) => mainSubjects.add(s));
  }

  await Promise.all([
    fetchStaticSubjects([...mainSubjects]).then(add),
    ...[...mocks].map((id) =>
      loadPastYearMockDataset(id).then((d) => add(d.questions)).catch(() => {}),
    ),
    ...[...ladderSubjects].map((id) =>
      loadLadderSubjectDataset(id as LadderSubjectId)
        .then((d) => add(d.keyedQuestions))
        .catch(() => {}),
    ),
  ]);

  const unresolvedMain = records.some(
    (r) => mainSubjects.has(r.subjectId) && !byId.has(r.questionId),
  );
  // Fall back to the full bank only if the targeted download missed something
  if (unresolvedMain || (withFresh && byId.size === 0)) add(await loadFullBank());

  const missed = records
    .map((r) => byId.get(r.questionId))
    .filter((q): q is McqQuestion => Boolean(q));
  return { missed, pool: [...byId.values()] };
}
