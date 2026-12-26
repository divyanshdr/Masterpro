import { McqQuestion } from '../types/fmge.ts';

export type LadderSubjectId =
  | 'ladder-anatomy'
  | 'ladder-biochem'
  | 'ladder-physiology'
  | 'ladder-pharmacology'
  | 'ladder-microbiology'
  | 'ladder-forensic-medicine'
  | 'ladder-psychiatry'
  | 'ladder-radiology'
  | 'ladder-obg'
  | 'ladder-ophthalmology'
  | 'ladder-pathology'
  | 'ladder-psm'
  | 'ladder-medicine'
  | 'ladder-pediatrics'
  | 'ladder-ent'
  | 'ladder-ortho'
  | 'ladder-surgery';

export interface LadderSubjectConfig {
  id: LadderSubjectId;
  name: string;
  shortName: string;
  subtitle: string;
  url: string;
  description: string;
  expectedRegions: number;
  expectedLessons: number;
  hasCroppedImages: boolean;
}

export const LADDER_SUBJECTS: LadderSubjectConfig[] = [
  {
    id: 'ladder-anatomy',
    name: 'Anatomy',
    shortName: 'Anatomy',
    subtitle: 'Prepladder Version X · Regional & Clinical Anatomy',
    url: './assets/aistudio/anatomy_mcqs_56b4543f.json',
    description:
      'Organized across 10 anatomical regions and 50 lessons with 302 extracted diagrams, scans, histology slides, clinical photos, and PYQ sets.',
    expectedRegions: 10,
    expectedLessons: 50,
    hasCroppedImages: true,
  },
  {
    id: 'ladder-biochem',
    name: 'Biochemistry',
    shortName: 'Biochemistry',
    subtitle: 'Prepladder Version X · Pathways, Clinical & Genetics',
    url: './assets/aistudio/biochemistry_ladder_mcqs.json',
    description:
      'Organized by biochemistry topic sub-sections with cropped diagrams, lab images, graphs, and PYQ sets.',
    expectedRegions: 7,
    expectedLessons: 28,
    hasCroppedImages: true,
  },
  {
    id: 'ladder-physiology',
    name: 'Physiology',
    shortName: 'Physiology',
    subtitle: 'Prepladder Version X · Systems, Curves & Mechanisms',
    url: './assets/aistudio/physiology_ladder_mcqs.json',
    description:
      'Organized by organ-system topic sub-sections with extracted graphs, diagrams, and PYQ sets.',
    expectedRegions: 9,
    expectedLessons: 38,
    hasCroppedImages: true,
  },
  {
    id: 'ladder-pathology',
    name: 'Pathology',
    shortName: 'Pathology',
    subtitle: 'Prepladder Version X · General, Systemic & Hematology',
    url: './assets/aistudio/pathology_ladder_mcqs.json',
    description:
      'Organized across 18 pathology sections and 79 lessons with cropped histopathology, smear, gross, and radiological images plus PYQ sets.',
    expectedRegions: 18,
    expectedLessons: 79,
    hasCroppedImages: true,
  },
  {
    id: 'ladder-pharmacology',
    name: 'Pharmacology',
    shortName: 'Pharma',
    subtitle: 'Prepladder Version X · Systems, Drugs & Mechanisms',
    url: './assets/aistudio/pharmacology_ladder_mcqs.json',
    description:
      'Organized by pharmacology system topic sub-sections with extracted clinical photos, graphs, X-rays, and PYQ sets.',
    expectedRegions: 13,
    expectedLessons: 55,
    hasCroppedImages: true,
  },
  {
    id: 'ladder-microbiology',
    name: 'Microbiology',
    shortName: 'Micro',
    subtitle: 'Prepladder Version X · Bacteriology, Virology, Mycology, Parasitology & Immunology',
    url: './assets/aistudio/microbiology_qbank_b0cb2bbf.json',
    description:
      'Organized across 6 microbiology sections and 42 lessons with cropped clinical images, option explanations, and PYQ sets.',
    expectedRegions: 6,
    expectedLessons: 42,
    hasCroppedImages: true,
  },
  {
    id: 'ladder-forensic-medicine',
    name: 'Forensic Medicine',
    shortName: 'FMT',
    subtitle: 'Prepladder Version X · Jurisprudence, Trauma & Toxicology',
    url: './assets/aistudio/forensic_medicine_ladder_mcqs.json',
    description:
      'Organized by forensic medicine topic sub-sections with extracted trauma, autopsy, ballistic, toxicology images, and PYQ sets.',
    expectedRegions: 7,
    expectedLessons: 23,
    hasCroppedImages: true,
  },
  {
    id: 'ladder-psychiatry',
    name: 'Psychiatry',
    shortName: 'Psychiatry',
    subtitle: 'Prepladder Version X · Clinical, Sleep & Neurocognitive',
    url: './assets/aistudio/psychiatry_ladder_mcqs.json',
    description:
      'Organized by psychiatry topic sub-sections with extracted neuroimaging, polysomnography, EEG/ECG images, and PYQ sets.',
    expectedRegions: 12,
    expectedLessons: 23,
    hasCroppedImages: true,
  },
  {
    id: 'ladder-radiology',
    name: 'Radiology',
    shortName: 'Radiology',
    subtitle: 'Prepladder Version X · Imaging, Signs & PYQs',
    url: './assets/aistudio/radiology_ladder_mcqs.json',
    description:
      'Organized by organ-system radiology topic sub-sections with extracted X-ray, CT, MRI, USG, angiogram, and PYQ images.',
    expectedRegions: 11,
    expectedLessons: 22,
    hasCroppedImages: true,
  },
  {
    id: 'ladder-obg',
    name: 'Obstetrics & Gynecology',
    shortName: 'OBG',
    subtitle: 'Prepladder Version X · Gynecology, Obstetrics & PYQs',
    url: './assets/aistudio/obg_ladder_mcqs.json',
    description:
      'Organized by gynecology and obstetrics topic sub-sections with extracted USG, HSG, instrument, partograph images, and PYQ sets.',
    expectedRegions: 13,
    expectedLessons: 44,
    hasCroppedImages: true,
  },
  {
    id: 'ladder-ophthalmology',
    name: 'Ophthalmology',
    shortName: 'Ophth',
    subtitle: 'Prepladder Version X · Clinical, Optics & PYQs',
    url: './assets/aistudio/ophthalmology_ladder_mcqs.json',
    description:
      'Complete Prepladder Version X Ophthalmology question bank with clinical images, optics, squint, retina, and previous year questions.',
    expectedRegions: 15,
    expectedLessons: 32,
    hasCroppedImages: true,
  },
  {
    id: 'ladder-psm',
    name: 'Community Medicine (PSM)',
    shortName: 'PSM',
    subtitle: 'Prepladder Version X · Epidemiology, Biostats & Programmes',
    url: './assets/aistudio/psm_ladder_mcqs.json',
    description:
      'Organized across 14 PSM sections and 65 lessons with cropped epidemiological graphs, program logos, vector plates, and PYQ sets.',
    expectedRegions: 14,
    expectedLessons: 65,
    hasCroppedImages: true,
  },
  {
    id: 'ladder-medicine',
    name: 'General Medicine',
    shortName: 'Medicine',
    subtitle: 'Prepladder Version X · Cardiology, Endocrinology, Neurology & Systems',
    url: './assets/aistudio/medicine_ladder_mcqs.json',
    description:
      'Organized across 11 organ-system sub-sections and 88 lessons with 365 cropped ECGs, X-rays, neuroimaging, clinical spotters, and PYQ sets.',
    expectedRegions: 11,
    expectedLessons: 88,
    hasCroppedImages: true,
  },
  {
    id: 'ladder-pediatrics',
    name: 'Pediatrics',
    shortName: 'Pediatrics',
    subtitle: 'Prepladder Version X · Neonatology, Growth, Genetics & Systems',
    url: './assets/aistudio/pediatrics_ladder_mcqs.json',
    description:
      'Organized across 16 pediatric sub-sections and 47 lessons with 407 clinical photos, X-rays, growth charts, solution figures, and PYQ sets.',
    expectedRegions: 16,
    expectedLessons: 47,
    hasCroppedImages: true,
  },
  {
    id: 'ladder-ent',
    name: 'ENT',
    shortName: 'ENT',
    subtitle: 'Prepladder Version X · Ear, Nose, Throat, Larynx & Head-Neck',
    url: './assets/aistudio/ent_ladder_mcqs.json',
    description:
      'Organized across 5 ENT sub-sections and 29 lessons with 168 extracted otoscopy, endoscopy, CT/X-ray, instrument images, and PYQ sets.',
    expectedRegions: 5,
    expectedLessons: 29,
    hasCroppedImages: true,
  },
  {
    id: 'ladder-ortho',
    name: 'Orthopedics',
    shortName: 'Ortho',
    subtitle: 'Prepladder Version X · Trauma, Spine, Tumors, Joints & Instruments',
    url: './assets/aistudio/ortho_ladder_mcqs.json',
    description:
      'Organized across 12 orthopedic sub-sections and 27 lessons with 278 extracted X-rays, MRIs, clinical signs, instrument images, and PYQ sets.',
    expectedRegions: 12,
    expectedLessons: 27,
    hasCroppedImages: true,
  },
  {
    id: 'ladder-surgery',
    name: 'General Surgery',
    shortName: 'Surgery',
    subtitle: 'Prepladder Version X · Breast, GI, Hepatobiliary, Urology, Trauma & Instruments',
    url: './assets/aistudio/surgery_ladder_mcqs.json',
    description:
      'Organized across 14 surgical sub-sections and 64 lessons with 371 extracted clinical photos, X-rays, CT scans, instrument images, and PYQ sets.',
    expectedRegions: 14,
    expectedLessons: 64,
    hasCroppedImages: true,
  },
];

export const LADDER_SUBJECT_ID: LadderSubjectId = 'ladder-anatomy';

export interface LadderMetadata {
  title: string;
  subject: string;
  sourceFile: string;
  totalPages: number;
  totalLessons: number;
  totalQuestions: number;
  completeQuestions: number;
  questionsWithFourOptions: number;
  questionsWithAnswerIndex: number;
  questionsWithExplanation: number;
  imageReferencedQuestions: number;
  questionsWithCroppedImages?: number;
  regions: string[];
}

export interface LadderLesson {
  lessonNumber: number;
  title: string;
  rawTitle: string;
  region: string;
  isPYQ: boolean;
  startPage: number;
  endPage: number;
  questionCount: number;
  completeCount: number;
  solutionCount: number;
}

export interface LadderRawQuestion {
  id: string;
  lessonNumber: number;
  lessonTitle: string;
  region: string;
  isPYQ: boolean;
  questionNumber: number;
  questionText: string;
  options: string[];
  correctAnswerIndex: number | null;
  correctAnswerLabel: string | null;
  correctAnswerText: string;
  explanation: string;
  hasImageReference: boolean;
  imageUrl?: string;
  imageUrls?: string[];
  explanationImageUrls?: string[];
  otherOptionsExplained?: Record<string, string>;
  reviewNote?: string;
  source: {
    book: string;
    questionPage: number;
    solutionPage?: number | null;
  };
  tags?: string[];
}

interface RawLadderDataset {
  schemaVersion: string;
  metadata: LadderMetadata;
  lessons: LadderLesson[];
  questions: LadderRawQuestion[];
}

export interface LadderQuestionRecord {
  id: string;
  subjectId: LadderSubjectId;
  lessonNumber: number;
  lessonTitle: string;
  region: string;
  isPYQ: boolean;
  questionNumber: number;
  questionPage: number;
  solutionPage: number | null;
  hasImageReference: boolean;
  hasCroppedImage: boolean;
  hasAnswerKey: boolean;
  isImageOptionPlaceholder: boolean;
  mcq: McqQuestion | null;
}

export interface LadderLessonSummary extends LadderLesson {
  keyedCount: number;
  unkeyedCount: number;
  imageRefCount: number;
  croppedImageCount: number;
  questionIds: string[];
}

export interface LadderRegionSummary {
  region: string;
  lessonCount: number;
  pyqLessonCount: number;
  totalCount: number;
  keyedCount: number;
  unkeyedCount: number;
  imageRefCount: number;
  croppedImageCount: number;
  pyqKeyedCount: number;
  questionIds: string[];
}

export interface LadderDataset {
  subjectId: LadderSubjectId;
  subjectName: string;
  schemaVersion: string;
  metadata: LadderMetadata;
  lessons: LadderLessonSummary[];
  regions: LadderRegionSummary[];
  records: LadderQuestionRecord[];
  keyedQuestions: McqQuestion[];
  unkeyedCount: number;
  pyqKeyedCount: number;
  imageRefKeyedCount: number;
  croppedImageKeyedCount: number;
}

const ANSWER_LETTERS = ['a', 'b', 'c', 'd', 'e'] as const;

const cachedDatasets = new Map<LadderSubjectId, LadderDataset>();
const inflightPromises = new Map<LadderSubjectId, Promise<LadderDataset>>();

function cleanOptionText(raw: string): string {
  return raw
    .replace(/\s*Correct Answers\s+Question\b[\s\S]*$/i, '')
    .replace(/\{\{\s*caption_text\s*\}\}/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function stripRealHtmlTags(raw: string): string {
  return raw.replace(
    /<\/?(?:img|br|p|div|span|strong|em|b|i|u|table|tr|td|th|thead|tbody|ul|ol|li|sup|sub|a|h[1-6])\b[^>]*>/gi,
    ' ',
  );
}

function cleanStemText(raw: string): string {
  return stripRealHtmlTags(raw)
    .replace(/\{\{\s*caption_text\s*\}\}/gi, '')
    .replace(/[ \t]+/g, ' ')
    .trim();
}

function cleanExplanationText(raw: string): string {
  if (!raw) return '';
  return stripRealHtmlTags(raw)
    .replace(/\{\{\s*caption_text\s*\}\}/gi, '')
    // Strip leaked image-caption HTML attribute fragments without eating adjacent table columns
    .replace(/[^\n"]*?"\s+(?=data-author=)/gi, '')
    .replace(/\bdata-(?:author|hash|license|source|tags)="[^"\n]*"/gi, '')
    .replace(/\b(?:height|width)="[^"\n]*"/gi, '')
    .replace(/\bsrc="https?:\/\/[^"\n]*"/gi, '')
    .replace(/\b(?:data-(?:author|hash|license|source|tags)|src)="[^\n]*/gi, '')
    .replace(/\s*\/>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function getMicrobiologyRegion(lessonNo: number): string {
  if (lessonNo <= 6) return 'General Microbiology';
  if (lessonNo <= 17) return 'Bacteriology';
  if (lessonNo <= 26) return 'Virology';
  if (lessonNo <= 30) return 'Mycology';
  if (lessonNo <= 37) return 'Parasitology';
  return 'Immunology';
}

interface RawArrayMcqItem {
  id?: string;
  lesson_no?: number;
  lesson?: string;
  question_no?: number;
  pdf_page?: number;
  question?: string;
  options?: Record<string, string> | string[];
  correct_answer?: string;
  correct_answer_text?: string;
  explanation?: string;
  why_other_options_wrong?: Record<string, string>;
  other_options_note?: string;
  answer_key_conflict?: string;
  options_missing_in_pdf?: boolean;
  note?: string;
  question_images?: string[];
  explanation_images?: string[];
}

const MICRO_UPLOADED_IMAGE_MAP: Record<string, string> = {
  'question_images/L01Q001_q1.jpg': './assets/aistudio/L01Q001_q1_a8e29c87.jpg',
  'question_images/L02Q001_q1.jpg': './assets/aistudio/L02Q001_q1_2cbc8a8b.jpg',
  'question_images/L02Q008_q1.jpg': './assets/aistudio/L02Q008_q1_7be4d6c1.jpg',
  'question_images/L02Q012_q1.jpg': './assets/aistudio/L02Q012_q1_86196fa8.jpg',
  'question_images/L02Q016_q1.jpg': './assets/aistudio/L02Q016_q1_2c3c909c.jpg',
  'question_images/L04Q006_q1.jpg': './assets/aistudio/L04Q006_q1_fc6e7298.jpg',
  'question_images/L05Q001_q1.jpg': './assets/aistudio/L05Q001_q1_292fdf4a.jpg',
  'question_images/L05Q005_q1.jpg': './assets/aistudio/L05Q005_q1_ed0767ad.jpg',
  'question_images/L05Q007_q1.jpg': './assets/aistudio/L05Q007_q1_caaf35d2.jpg',
  'question_images/L05Q008_q1.jpg': './assets/aistudio/L05Q008_q1_f4d03763.jpg',
  'question_images/L05Q011_q1.jpg': './assets/aistudio/L05Q011_q1_2b457355.jpg',
  'question_images/L06Q004_q1.jpg': './assets/aistudio/L06Q004_q1_1423ef73.jpg',
  'question_images/L06Q009_q1.jpg': './assets/aistudio/L06Q009_q1_46aadaf0.jpg',
  'question_images/L06Q016_q1.jpg': './assets/aistudio/L06Q016_q1_b3cbb322.jpg',
  'question_images/L06Q025_q1.jpg': './assets/aistudio/L06Q025_q1_8f2a790f.jpg',
  'question_images/L06Q038_q1.jpg': './assets/aistudio/L06Q038_q1_f8b6ee00.jpg',
  'question_images/L06Q039_q1.jpg': './assets/aistudio/L06Q039_q1_16c103a5.jpg',
  'question_images/L06Q044_q1.jpg': './assets/aistudio/L06Q044_q1_e76fd8fe.jpg',
  'question_images/L07Q015_q1.jpg': './assets/aistudio/L07Q015_q1_6b512eeb.jpg',
  'question_images/L07Q015_q2.jpg': './assets/aistudio/L07Q015_q2_eca7b3c0.jpg',
  'question_images/L08Q007_q1.jpg': './assets/aistudio/L08Q007_q1_5b497f9b.jpg',
  'question_images/L09Q002_q1.jpg': './assets/aistudio/L09Q002_q1_1b8b2f10.jpg',
  'question_images/L09Q021_q1.jpg': './assets/aistudio/L09Q021_q1_7eafd5eb.jpg',
  'question_images/L09Q021_q2.jpg': './assets/aistudio/L09Q021_q2_faa4b024.jpg',
  'question_images/L09Q021_q3.jpg': './assets/aistudio/L09Q021_q3_ae83d377.jpg',
  'question_images/L09Q021_q4.jpg': './assets/aistudio/L09Q021_q4_f02d58f6.jpg',
  'question_images/L17Q046_q2.jpg': './assets/aistudio/L17Q046_q2_11b8a3fb.jpg',
  'question_images/L17Q060_q1.jpg': './assets/aistudio/L17Q060_q1_f888dbbc.jpg',
  'question_images/L17Q061_q1.jpg': './assets/aistudio/L17Q061_q1_3a4aff89.jpg',
  'question_images/L17Q077_q1.jpg': './assets/aistudio/L17Q077_q1_0625dade.jpg',
  'question_images/L17Q082_q1.jpg': './assets/aistudio/L17Q082_q1_deff03e6.jpg',
  'question_images/L17Q083_q1.jpg': './assets/aistudio/L17Q083_q1_80c40572.jpg',
  'question_images/L17Q087_q1.jpg': './assets/aistudio/L17Q087_q1_1e397c2a.jpg',
  'question_images/L17Q092_q1.jpg': './assets/aistudio/L17Q092_q1_155f5adc.jpg',
  'question_images/L17Q092_q2.jpg': './assets/aistudio/L17Q092_q2_66a3a086.jpg',
  'question_images/L17Q093_q1.jpg': './assets/aistudio/L17Q093_q1_5d700d1a.jpg',
  'question_images/L17Q094_q1.jpg': './assets/aistudio/L17Q094_q1_cb56471e.jpg',
  'question_images/L17Q096_q1.jpg': './assets/aistudio/L17Q096_q1_bfc46076.jpg',
  'question_images/L17Q099_q1.jpg': './assets/aistudio/L17Q099_q1_78b8b2b8.jpg',
  'question_images/L17Q102_q1.jpg': './assets/aistudio/L17Q102_q1_5efdfa4d.jpg',
  'question_images/L17Q103_q1.jpg': './assets/aistudio/L17Q103_q1_f2615b71.jpg',
  'question_images/L17Q105_q1.jpg': './assets/aistudio/L17Q105_q1_e6f92358.jpg',
  'question_images/L17Q113_q1.jpg': './assets/aistudio/L17Q113_q1_820033f7.jpg',
  'question_images/L17Q132_q1.jpg': './assets/aistudio/L17Q132_q1_5428ef2c.jpg',
  'question_images/L17Q137_q1.jpg': './assets/aistudio/L17Q137_q1_8d189be2.jpg',
};

function toMicroImageSlotUrl(rawPath: string): { url: string; isPresent: boolean } {
  const cleaned = rawPath.trim().replace(/^\.?\//, '');
  if (MICRO_UPLOADED_IMAGE_MAP[cleaned]) {
    return { url: MICRO_UPLOADED_IMAGE_MAP[cleaned], isPresent: true };
  }
  if (cleaned.startsWith('assets/') || cleaned.startsWith('src/assets/')) {
    return { url: `./${cleaned}`, isPresent: false };
  }
  const isQuestionImagePresent = cleaned.startsWith('question_images/');
  return {
    url: `./assets/aistudio/ladder-microbiology-images/${cleaned}`,
    isPresent: isQuestionImagePresent,
  };
}

function normalizeRawArrayDataset(
  config: LadderSubjectConfig,
  rawList: RawArrayMcqItem[],
): LadderDataset {
  const regionOrder = [
    'General Microbiology',
    'Bacteriology',
    'Virology',
    'Mycology',
    'Parasitology',
    'Immunology',
  ];

  const lessonMetaMap = new Map<
    number,
    {
      lessonNumber: number;
      title: string;
      region: string;
      isPYQ: boolean;
      startPage: number;
      endPage: number;
      questionCount: number;
      completeCount: number;
      solutionCount: number;
    }
  >();

  for (const item of rawList) {
    const lessonNo = Number(item.lesson_no) || 1;
    const title = (item.lesson ?? `Lesson ${lessonNo}`).trim();
    const region = getMicrobiologyRegion(lessonNo);
    const isPYQ = /previous year/i.test(title);
    const page = Number(item.pdf_page) || 0;
    const existing = lessonMetaMap.get(lessonNo);
    if (!existing) {
      lessonMetaMap.set(lessonNo, {
        lessonNumber: lessonNo,
        title,
        region,
        isPYQ,
        startPage: page,
        endPage: page,
        questionCount: 1,
        completeCount: 1,
        solutionCount: item.explanation ? 1 : 0,
      });
    } else {
      existing.questionCount += 1;
      existing.completeCount += 1;
      if (item.explanation) existing.solutionCount += 1;
      if (page > 0) {
        existing.startPage = existing.startPage > 0 ? Math.min(existing.startPage, page) : page;
        existing.endPage = Math.max(existing.endPage, page);
      }
    }
  }

  const orderedLessonMetas = Array.from(lessonMetaMap.values()).sort(
    (a, b) => a.lessonNumber - b.lessonNumber,
  );

  const syntheticLessons: LadderLesson[] = orderedLessonMetas.map((l) => ({
    lessonNumber: l.lessonNumber,
    title: l.title,
    rawTitle: l.title,
    region: l.region,
    isPYQ: l.isPYQ,
    startPage: l.startPage,
    endPage: l.endPage,
    questionCount: l.questionCount,
    completeCount: l.completeCount,
    solutionCount: l.solutionCount,
  }));

  const records: LadderQuestionRecord[] = [];
  const keyedQuestions: McqQuestion[] = [];
  const lessonStats = new Map<
    number,
    {
      keyedCount: number;
      unkeyedCount: number;
      imageRefCount: number;
      croppedImageCount: number;
      questionIds: string[];
    }
  >();
  const regionStats = new Map<
    string,
    {
      lessonCount: number;
      pyqLessonCount: number;
      totalCount: number;
      keyedCount: number;
      unkeyedCount: number;
      imageRefCount: number;
      croppedImageCount: number;
      pyqKeyedCount: number;
      questionIds: string[];
    }
  >();

  for (const r of regionOrder) {
    regionStats.set(r, {
      lessonCount: 0,
      pyqLessonCount: 0,
      totalCount: 0,
      keyedCount: 0,
      unkeyedCount: 0,
      imageRefCount: 0,
      croppedImageCount: 0,
      pyqKeyedCount: 0,
      questionIds: [],
    });
  }

  for (const l of syntheticLessons) {
    lessonStats.set(l.lessonNumber, {
      keyedCount: 0,
      unkeyedCount: 0,
      imageRefCount: 0,
      croppedImageCount: 0,
      questionIds: [],
    });
    const rStat = regionStats.get(l.region);
    if (rStat) {
      rStat.lessonCount += 1;
      if (l.isPYQ) rStat.pyqLessonCount += 1;
    }
  }

  const OPTION_KEYS = ['A', 'B', 'C', 'D', 'E'] as const;
  let unkeyedCount = 0;
  let pyqKeyedCount = 0;
  let imageRefKeyedCount = 0;
  let croppedImageKeyedCount = 0;
  let totalPages = 0;

  rawList.forEach((item, idx) => {
    const lessonNo = Number(item.lesson_no) || 1;
    const lessonTitle = (item.lesson ?? `Lesson ${lessonNo}`).trim();
    const region = getMicrobiologyRegion(lessonNo);
    const isPYQ = /previous year/i.test(lessonTitle);
    const page = Number(item.pdf_page) || 0;
    if (page > totalPages) totalPages = page;

    const rawId = item.id ? String(item.id).trim() : `L${String(lessonNo).padStart(2, '0')}Q${idx + 1}`;
    const qId = rawId.startsWith('micro-') ? rawId : `micro-${rawId}`;

    let cleanedOptions: string[] = [];
    let isImageOptionPlaceholder = item.options_missing_in_pdf === true;

    if (Array.isArray(item.options)) {
      cleanedOptions = item.options
        .slice(0, 5)
        .map((opt) => cleanOptionText(String(opt ?? '')))
        .filter(Boolean);
    } else if (item.options && typeof item.options === 'object') {
      const optMap = item.options;
      for (const k of OPTION_KEYS) {
        const val = optMap[k] ?? optMap[k.toLowerCase()];
        if (typeof val === 'string' && val.trim()) {
          cleanedOptions.push(cleanOptionText(val));
        }
      }
    }

    if (cleanedOptions.length === 0 && item.options_missing_in_pdf) {
      isImageOptionPlaceholder = true;
      cleanedOptions = [
        'Option A — Image option (awaiting image)',
        'Option B — Image option (awaiting image)',
        'Option C — Image option (awaiting image)',
        'Option D — Image option (awaiting image)',
      ];
    }

    const answerLetter = typeof item.correct_answer === 'string'
      ? item.correct_answer.trim().toUpperCase()
      : '';
    const answerLetterIndex = OPTION_KEYS.indexOf(answerLetter as (typeof OPTION_KEYS)[number]);
    const hasValidKey =
      cleanedOptions.length >= 4 &&
      answerLetterIndex >= 0 &&
      answerLetterIndex < cleanedOptions.length;

    const qImages = Array.isArray(item.question_images)
      ? item.question_images.filter((p) => typeof p === 'string' && p.trim().length > 0)
      : [];
    const eImages = Array.isArray(item.explanation_images)
      ? item.explanation_images.filter((p) => typeof p === 'string' && p.trim().length > 0)
      : [];

    const qImageSlots = qImages.map(toMicroImageSlotUrl);
    const eImageSlots = eImages.map(toMicroImageSlotUrl);
    const resolvedQImageUrls = qImageSlots.map((slot) => slot.url);
    const resolvedEImageUrls = eImageSlots.map((slot) => slot.url);
    const hasCroppedImage = qImageSlots.some((slot) => slot.isPresent);
    const hasImageFlag =
      resolvedQImageUrls.length > 0 || item.options_missing_in_pdf === true;

    const lStat = lessonStats.get(lessonNo)!;
    const rStat = regionStats.get(region)!;
    rStat.totalCount += 1;

    let mcq: McqQuestion | null = null;

    if (hasValidKey) {
      const otherExplained: Record<string, string> = {};
      if (item.why_other_options_wrong && typeof item.why_other_options_wrong === 'object') {
        for (const [k, v] of Object.entries(item.why_other_options_wrong)) {
          if (typeof v === 'string' && v.trim()) {
            otherExplained[k.trim().toUpperCase()] = cleanExplanationText(v);
          }
        }
      }
      if (
        Object.keys(otherExplained).length === 0 &&
        typeof item.other_options_note === 'string' &&
        item.other_options_note.trim()
      ) {
        otherExplained['Note'] = cleanExplanationText(item.other_options_note);
      }

      const notes: string[] = [];
      if (typeof item.note === 'string' && item.note.trim()) {
        notes.push(item.note.trim());
      }
      if (typeof item.answer_key_conflict === 'string' && item.answer_key_conflict.trim()) {
        notes.push(item.answer_key_conflict.trim());
      }

      const cleanedExp = cleanExplanationText(item.explanation ?? '');
      const answerText = item.correct_answer_text
        ? cleanOptionText(item.correct_answer_text)
        : cleanedOptions[answerLetterIndex];

      mcq = {
        id: qId,
        subjectId: config.id,
        subject: config.name,
        topic: `${region} · L${lessonNo}`,
        question: cleanStemText(item.question ?? ''),
        options: cleanedOptions,
        correctIndex: answerLetterIndex,
        correctAnswerLetter: ANSWER_LETTERS[answerLetterIndex],
        correctAnswerText: answerText || cleanedOptions[answerLetterIndex],
        explanation:
          cleanedExp || 'No written explanation was provided in the source PDF for this item.',
        otherOptionsExplained:
          Object.keys(otherExplained).length > 0 ? otherExplained : undefined,
        reference: `Prepladder Version X · Lesson ${lessonNo}: ${lessonTitle}${page > 0 ? ` (p. ${page})` : ''}`,
        hasImage: hasImageFlag,
        imageUrl: resolvedQImageUrls[0],
        imageUrls: resolvedQImageUrls.length > 0 ? resolvedQImageUrls : undefined,
        explanationImageUrls: resolvedEImageUrls.length > 0 ? resolvedEImageUrls : undefined,
        note: notes.length > 0 ? notes.join(' · ') : undefined,
        yearTag: isPYQ ? 'PYQ' : undefined,
      };

      keyedQuestions.push(mcq);
      lStat.keyedCount += 1;
      lStat.questionIds.push(qId);
      rStat.keyedCount += 1;
      rStat.questionIds.push(qId);
      if (isPYQ) {
        pyqKeyedCount += 1;
        rStat.pyqKeyedCount += 1;
      }
      if (hasImageFlag) {
        imageRefKeyedCount += 1;
        lStat.imageRefCount += 1;
        rStat.imageRefCount += 1;
      }
      if (hasCroppedImage) {
        croppedImageKeyedCount += 1;
        lStat.croppedImageCount += 1;
        rStat.croppedImageCount += 1;
      }
    } else {
      unkeyedCount += 1;
      lStat.unkeyedCount += 1;
      rStat.unkeyedCount += 1;
    }

    records.push({
      id: qId,
      subjectId: config.id,
      lessonNumber: lessonNo,
      lessonTitle,
      region,
      isPYQ,
      questionNumber: Number(item.question_no) || idx + 1,
      questionPage: page,
      solutionPage: null,
      hasImageReference: hasImageFlag,
      hasCroppedImage,
      hasAnswerKey: hasValidKey,
      isImageOptionPlaceholder,
      mcq,
    });
  });

  const lessons: LadderLessonSummary[] = syntheticLessons.map((lesson) => {
    const stat = lessonStats.get(lesson.lessonNumber) ?? {
      keyedCount: 0,
      unkeyedCount: 0,
      imageRefCount: 0,
      croppedImageCount: 0,
      questionIds: [],
    };
    return { ...lesson, ...stat };
  });

  const regions: LadderRegionSummary[] = regionOrder
    .map((region) => {
      const stat = regionStats.get(region)!;
      return { region, ...stat };
    })
    .filter((r) => r.totalCount > 0);

  return {
    subjectId: config.id,
    subjectName: config.name,
    schemaVersion: '1.0',
    metadata: {
      title: 'Prepladder Version X Qbank — Microbiology',
      subject: config.name,
      sourceFile: 'Microbiology_Prepladder_Version_X_Qbank.pdf',
      totalPages,
      totalLessons: lessons.length,
      totalQuestions: rawList.length,
      completeQuestions: keyedQuestions.length,
      questionsWithFourOptions: keyedQuestions.length,
      questionsWithAnswerIndex: keyedQuestions.length,
      questionsWithExplanation: keyedQuestions.length,
      imageReferencedQuestions: imageRefKeyedCount,
      questionsWithCroppedImages: croppedImageKeyedCount,
      regions: regions.map((r) => r.region),
    },
    lessons,
    regions,
    records,
    keyedQuestions,
    unkeyedCount,
    pyqKeyedCount,
    imageRefKeyedCount,
    croppedImageKeyedCount,
  };
}

function buildReferenceLine(q: LadderRawQuestion): string {
  const qPage = q.source?.questionPage ? `p. ${q.source.questionPage}` : '';
  const sPage = q.source?.solutionPage ? `sol. p. ${q.source.solutionPage}` : '';
  const pages = [qPage, sPage].filter(Boolean).join(' / ');
  const pageSuffix = pages ? ` (${pages})` : '';
  return `Prepladder Version X · Lesson ${q.lessonNumber}: ${q.lessonTitle}${pageSuffix}`;
}

function normalizeDataset(
  config: LadderSubjectConfig,
  raw: RawLadderDataset,
): LadderDataset {
  const records: LadderQuestionRecord[] = [];
  const keyedQuestions: McqQuestion[] = [];

  const lessonStats = new Map<
    number,
    {
      keyedCount: number;
      unkeyedCount: number;
      imageRefCount: number;
      croppedImageCount: number;
      questionIds: string[];
    }
  >();
  const regionStats = new Map<
    string,
    {
      lessonCount: number;
      pyqLessonCount: number;
      totalCount: number;
      keyedCount: number;
      unkeyedCount: number;
      imageRefCount: number;
      croppedImageCount: number;
      pyqKeyedCount: number;
      questionIds: string[];
    }
  >();

  for (const lesson of raw.lessons) {
    lessonStats.set(lesson.lessonNumber, {
      keyedCount: 0,
      unkeyedCount: 0,
      imageRefCount: 0,
      croppedImageCount: 0,
      questionIds: [],
    });
    const rStat = regionStats.get(lesson.region) ?? {
      lessonCount: 0,
      pyqLessonCount: 0,
      totalCount: 0,
      keyedCount: 0,
      unkeyedCount: 0,
      imageRefCount: 0,
      croppedImageCount: 0,
      pyqKeyedCount: 0,
      questionIds: [],
    };
    rStat.lessonCount += 1;
    if (lesson.isPYQ) rStat.pyqLessonCount += 1;
    regionStats.set(lesson.region, rStat);
  }

  let unkeyedCount = 0;
  let pyqKeyedCount = 0;
  let imageRefKeyedCount = 0;
  let croppedImageKeyedCount = 0;

  for (const q of raw.questions) {
    const cleanedOptions = (Array.isArray(q.options) ? q.options : [])
      .slice(0, 5)
      .map((opt) => cleanOptionText(String(opt ?? '')));

    const isImageOptionPlaceholder = cleanedOptions.some((opt) =>
      /\[Image Option/i.test(opt),
    );

    const hasValidKey =
      cleanedOptions.length >= 4 &&
      typeof q.correctAnswerIndex === 'number' &&
      q.correctAnswerIndex >= 0 &&
      q.correctAnswerIndex < cleanedOptions.length;

    const resolvedUrls =
      Array.isArray(q.imageUrls) && q.imageUrls.length > 0
        ? q.imageUrls.filter(Boolean)
        : q.imageUrl
          ? [q.imageUrl]
          : [];
    const hasCroppedImage = resolvedUrls.length > 0;
    const hasImageFlag = hasCroppedImage || q.hasImageReference === true;

    const lStat = lessonStats.get(q.lessonNumber) ?? {
      keyedCount: 0,
      unkeyedCount: 0,
      imageRefCount: 0,
      croppedImageCount: 0,
      questionIds: [],
    };
    const rStat = regionStats.get(q.region) ?? {
      lessonCount: 0,
      pyqLessonCount: 0,
      totalCount: 0,
      keyedCount: 0,
      unkeyedCount: 0,
      imageRefCount: 0,
      croppedImageCount: 0,
      pyqKeyedCount: 0,
      questionIds: [],
    };

    rStat.totalCount += 1;

    let mcq: McqQuestion | null = null;

    if (hasValidKey) {
      const idx = q.correctAnswerIndex as number;
      const cleanedExp = cleanExplanationText(q.explanation ?? '');
      const otherExplained: Record<string, string> = {};
      if (q.otherOptionsExplained && typeof q.otherOptionsExplained === 'object') {
        for (const [k, v] of Object.entries(q.otherOptionsExplained)) {
          if (typeof v === 'string' && v.trim()) {
            otherExplained[k.trim().toUpperCase()] = cleanExplanationText(v);
          }
        }
      }
      const notes: string[] = [];
      if (typeof q.reviewNote === 'string' && q.reviewNote.trim()) {
        notes.push(q.reviewNote.trim());
      }
      if (hasImageFlag && !hasCroppedImage) {
        notes.push('Source PDF includes an image/diagram reference not bundled offline.');
      }
      if (isImageOptionPlaceholder) {
        notes.push('Answer options correspond to labeled regions in the source PDF diagram.');
      }

      const resolvedExplanationUrls =
        Array.isArray(q.explanationImageUrls) && q.explanationImageUrls.length > 0
          ? q.explanationImageUrls.filter(Boolean)
          : [];

      const answerText = q.correctAnswerText
        ? cleanOptionText(q.correctAnswerText)
        : cleanedOptions[idx];

      mcq = {
        id: q.id,
        subjectId: config.id,
        subject: config.name,
        topic: `${q.region} · L${q.lessonNumber}`,
        question: cleanStemText(q.questionText ?? ''),
        options: cleanedOptions,
        correctIndex: idx,
        correctAnswerLetter: ANSWER_LETTERS[idx],
        correctAnswerText: answerText || cleanedOptions[idx],
        explanation:
          cleanedExp || 'No written explanation was provided in the source PDF for this item.',
        otherOptionsExplained:
          Object.keys(otherExplained).length > 0 ? otherExplained : undefined,
        reference: buildReferenceLine(q),
        hasImage: hasImageFlag,
        imageUrl: resolvedUrls[0],
        imageUrls: resolvedUrls.length > 1 ? resolvedUrls : undefined,
        explanationImageUrls:
          resolvedExplanationUrls.length > 0 ? resolvedExplanationUrls : undefined,
        note: notes.length > 0 ? notes.join(' ') : undefined,
        yearTag: q.isPYQ ? 'PYQ' : undefined,
      };

      keyedQuestions.push(mcq);
      lStat.keyedCount += 1;
      lStat.questionIds.push(q.id);
      rStat.keyedCount += 1;
      rStat.questionIds.push(q.id);
      if (q.isPYQ) {
        pyqKeyedCount += 1;
        rStat.pyqKeyedCount += 1;
      }
      if (hasImageFlag) {
        imageRefKeyedCount += 1;
        lStat.imageRefCount += 1;
        rStat.imageRefCount += 1;
      }
      if (hasCroppedImage) {
        croppedImageKeyedCount += 1;
        lStat.croppedImageCount += 1;
        rStat.croppedImageCount += 1;
      }
    } else {
      unkeyedCount += 1;
      lStat.unkeyedCount += 1;
      rStat.unkeyedCount += 1;
    }

    lessonStats.set(q.lessonNumber, lStat);
    regionStats.set(q.region, rStat);

    records.push({
      id: q.id,
      subjectId: config.id,
      lessonNumber: q.lessonNumber,
      lessonTitle: q.lessonTitle,
      region: q.region,
      isPYQ: q.isPYQ,
      questionNumber: q.questionNumber,
      questionPage: q.source?.questionPage ?? 0,
      solutionPage: q.source?.solutionPage ?? null,
      hasImageReference: hasImageFlag,
      hasCroppedImage,
      hasAnswerKey: hasValidKey,
      isImageOptionPlaceholder,
      mcq,
    });
  }

  const lessons: LadderLessonSummary[] = raw.lessons.map((lesson) => {
    const stat = lessonStats.get(lesson.lessonNumber) ?? {
      keyedCount: 0,
      unkeyedCount: 0,
      imageRefCount: 0,
      croppedImageCount: 0,
      questionIds: [],
    };
    return {
      ...lesson,
      ...stat,
    };
  });

  const regions: LadderRegionSummary[] = (raw.metadata.regions ?? []).map((region) => {
    const stat = regionStats.get(region) ?? {
      lessonCount: 0,
      pyqLessonCount: 0,
      totalCount: 0,
      keyedCount: 0,
      unkeyedCount: 0,
      imageRefCount: 0,
      croppedImageCount: 0,
      pyqKeyedCount: 0,
      questionIds: [],
    };
    return { region, ...stat };
  });

  return {
    subjectId: config.id,
    subjectName: config.name,
    schemaVersion: raw.schemaVersion,
    metadata: raw.metadata,
    lessons,
    regions,
    records,
    keyedQuestions,
    unkeyedCount,
    pyqKeyedCount,
    imageRefKeyedCount,
    croppedImageKeyedCount,
  };
}

const RETRYABLE_HTTP_STATUSES = new Set([429, 502, 503, 504]);
const LADDER_LOAD_CONCURRENCY = 4;
const LADDER_RETRY_COOLDOWN_MS = 15_000;
const failedCooldownBySubject = new Map<LadderSubjectId, number>();

export function getCachedLadderDatasets(): LadderDataset[] {
  const out: LadderDataset[] = [];
  for (const s of LADDER_SUBJECTS) {
    const ds = cachedDatasets.get(s.id);
    if (ds) out.push(ds);
  }
  return out;
}

async function fetchWithRateLimitRetry(
  url: string,
  init?: RequestInit,
  maxRetries = 3,
): Promise<Response> {
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(url, init);
    if (!RETRYABLE_HTTP_STATUSES.has(res.status) || attempt >= maxRetries) {
      return res;
    }
    const retryAfter = Number(res.headers.get('retry-after') ?? '');
    const waitMs =
      Number.isFinite(retryAfter) && retryAfter > 0
        ? Math.min(10_000, Math.max(1000, Math.round(retryAfter * 1000)))
        : 1000 * Math.pow(2, attempt);
    await new Promise((resolve) => setTimeout(resolve, waitMs));
  }
}

export async function loadLadderSubjectDataset(
  subjectId: LadderSubjectId,
): Promise<LadderDataset> {
  const cached = cachedDatasets.get(subjectId);
  if (cached) return cached;

  const inflight = inflightPromises.get(subjectId);
  if (inflight) return inflight;

  const config = LADDER_SUBJECTS.find((s) => s.id === subjectId);
  if (!config) {
    throw new Error(`Unknown Ladder Qbank subject: ${subjectId}`);
  }

  const cooldownUntil = failedCooldownBySubject.get(subjectId) ?? 0;
  if (Date.now() < cooldownUntil) {
    throw new Error(`Rate limit reached while loading ${config.name}. Please retry shortly.`);
  }

  const promise = fetchWithRateLimitRetry(config.url, { cache: 'default' })
    .then(async (res) => {
      if (res.status === 429) {
        failedCooldownBySubject.set(subjectId, Date.now() + LADDER_RETRY_COOLDOWN_MS);
        throw new Error(
          `Rate limit exceeded (429) while loading ${config.name}. Please wait a moment and retry.`,
        );
      }
      if (!res.ok) {
        throw new Error(`Unable to load Ladder Qbank ${config.name} (${res.status}).`);
      }
      const raw = (await res.json()) as RawLadderDataset | RawArrayMcqItem[];
      const normalized = Array.isArray(raw)
        ? normalizeRawArrayDataset(config, raw)
        : Array.isArray(raw.lessons) && Array.isArray(raw.questions)
          ? normalizeDataset(config, raw)
          : (() => {
              throw new Error(`Ladder Qbank ${config.name} file is malformed.`);
            })();
      failedCooldownBySubject.delete(subjectId);
      cachedDatasets.set(subjectId, normalized);
      return normalized;
    })
    .finally(() => {
      inflightPromises.delete(subjectId);
    });

  inflightPromises.set(subjectId, promise);
  return promise;
}

let inflightAllLadderPromise: Promise<LadderDataset[]> | null = null;

export async function loadAllLadderDatasets(
  onProgress?: (loaded: number, total: number) => void,
): Promise<LadderDataset[]> {
  if (LADDER_SUBJECTS.every((s) => cachedDatasets.has(s.id))) {
    const all = LADDER_SUBJECTS.map((s) => cachedDatasets.get(s.id)!);
    onProgress?.(all.length, all.length);
    return all;
  }

  if (inflightAllLadderPromise) {
    return inflightAllLadderPromise;
  }

  const run = (async () => {
    const results: LadderDataset[] = [];
    const queue = [...LADDER_SUBJECTS];
    let completed = 0;
    let firstError: unknown = null;
    let rateLimited = false;

    const worker = async () => {
      while (queue.length > 0 && !rateLimited) {
        const subject = queue.shift();
        if (!subject) break;
        try {
          const ds = await loadLadderSubjectDataset(subject.id);
          results.push(ds);
        } catch (err) {
          if (!firstError) firstError = err;
          const msg = err instanceof Error ? err.message : '';
          if (/429|rate limit/i.test(msg)) {
            rateLimited = true;
          }
        } finally {
          completed += 1;
          onProgress?.(completed, LADDER_SUBJECTS.length);
        }
      }
    };

    const workers = Array.from(
      { length: Math.min(LADDER_LOAD_CONCURRENCY, queue.length) },
      () => worker(),
    );
    await Promise.all(workers);

    if (results.length === 0 && firstError) {
      throw firstError;
    }

    const orderIndex = new Map(LADDER_SUBJECTS.map((s, idx) => [s.id, idx]));
    results.sort(
      (a, b) => (orderIndex.get(a.subjectId) ?? 0) - (orderIndex.get(b.subjectId) ?? 0),
    );
    return results;
  })();

  inflightAllLadderPromise = run;
  try {
    return await run;
  } finally {
    inflightAllLadderPromise = null;
  }
}

export async function loadLadderDataset(): Promise<LadderDataset> {
  return loadLadderSubjectDataset(LADDER_SUBJECT_ID);
}
