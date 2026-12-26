import fs from 'fs';
import path from 'path';
import {
  DifficultyCounts,
  McqQuestion,
  QuestionDifficulty,
  SubjectSummary,
} from '../src/types/fmge.ts';
import { FMGE_SUBJECTS, SUBJECT_MAP } from './subjectCatalog.ts';

const DATA_ROOT = path.resolve(process.cwd(), 'data');
const SUBJECTS_DIR = path.resolve(DATA_ROOT, 'subjects');
const SYNC_SOURCES: Record<string, string> = {
  anatomy: path.resolve(process.cwd(), 'public', 'assets', 'aistudio', 'anatomy_mcq_a8b08da3.json'),
  physiology: path.resolve(process.cwd(), 'public', 'assets', 'aistudio', 'physiology_mcq.json'),
  biochemistry: path.resolve(process.cwd(), 'public', 'assets', 'aistudio', 'biochemistry_mcq.json'),
  pathology: path.resolve(process.cwd(), 'public', 'assets', 'aistudio', 'pathology_mcq.json'),
  pharmacology: path.resolve(process.cwd(), 'public', 'assets', 'aistudio', 'pharmacology_mcq.json'),
  microbiology: path.resolve(process.cwd(), 'public', 'assets', 'aistudio', 'microbiology_mcq.json'),
  'forensic-medicine': path.resolve(process.cwd(), 'public', 'assets', 'aistudio', 'forensic_medicine_mcq.json'),
  ophthalmology: path.resolve(process.cwd(), 'public', 'assets', 'aistudio', 'ophthalmology_mcq.json'),
  orthopedics: path.resolve(process.cwd(), 'public', 'assets', 'aistudio', 'orthopedics_mcq.json'),
  dermatology: path.resolve(process.cwd(), 'public', 'assets', 'aistudio', 'dermatology_mcq.json'),
  psychiatry: path.resolve(process.cwd(), 'public', 'assets', 'aistudio', 'psychiatry_mcq.json'),
  ent: path.resolve(process.cwd(), 'public', 'assets', 'aistudio', 'ent_mcq.json'),
  anesthesiology: path.resolve(process.cwd(), 'public', 'assets', 'aistudio', 'anesthesiology_mcq.json'),
  radiology: path.resolve(process.cwd(), 'public', 'assets', 'aistudio', 'radiology_mcq.json'),
  pediatrics: path.resolve(process.cwd(), 'public', 'assets', 'aistudio', 'pediatrics_mcq.json'),
  'community-medicine': path.resolve(process.cwd(), 'public', 'assets', 'aistudio', 'community_medicine_mcq.json'),
  medicine: path.resolve(process.cwd(), 'public', 'assets', 'aistudio', 'medicine_mcq.json'),
  surgery: path.resolve(process.cwd(), 'public', 'assets', 'aistudio', 'surgery_mcq.json'),
  obg: path.resolve(process.cwd(), 'public', 'assets', 'aistudio', 'obg_mcq.json'),
};

const STARTER_QUESTIONS: Record<string, Omit<McqQuestion, 'subjectId'>[]> = {
  physiology: [
    {
      id: 'phys-sample-1',
      question:
        'During the cardiac cycle, the first heart sound (S1) coincides with which mechanical event?',
      options: [
        'Opening of the aortic and pulmonary valves',
        'Closure of the mitral and tricuspid valves',
        'Rapid ventricular filling phase',
        'Closure of the semilunar valves',
      ],
      correctIndex: 1,
      correctAnswerLetter: 'b',
      correctAnswerText: 'Closure of the mitral and tricuspid valves',
      explanation:
        'S1 ("lub") is produced by closure of the atrioventricular (mitral and tricuspid) valves at the onset of ventricular systole (isovolumetric contraction). S2 is produced by closure of the semilunar valves.',
      topic: 'Cardiovascular',
      difficulty: 'Medium',
      reference: 'Guyton & Hall Textbook of Medical Physiology',
      rating: 4.7,
      ratingCount: 12,
    },
  ],
  biochemistry: [
    {
      id: 'biochem-sample-1',
      question:
        'A newborn develops vomiting, lethargy, and jaundice shortly after starting breast milk. Urine reducing substances are positive while glucose oxidase strip is negative. Deficiency of which enzyme is most likely?',
      options: [
        'Fructokinase',
        'Galactose-1-phosphate uridylyltransferase',
        'Glucose-6-phosphatase',
        'Aldolase B',
      ],
      correctIndex: 1,
      correctAnswerLetter: 'b',
      correctAnswerText: 'Galactose-1-phosphate uridylyltransferase',
      explanation:
        'Classic galactosemia results from galactose-1-phosphate uridylyltransferase (GALT) deficiency. Galactose accumulates after lactose intake, giving positive reducing sugars in urine with a negative glucose-specific dipstick.',
      topic: 'Carbohydrate Metabolism',
      difficulty: 'Hard',
      reference: 'Harper’s Illustrated Biochemistry',
      rating: 4.8,
      ratingCount: 18,
    },
  ],
  pathology: [
    {
      id: 'path-sample-1',
      question:
        'A renal biopsy from a child with nephrotic syndrome shows normal glomeruli on light microscopy and effacement of podocyte foot processes on electron microscopy. What is the diagnosis?',
      options: [
        'Focal segmental glomerulosclerosis',
        'Minimal change disease',
        'Membranous nephropathy',
        'IgA nephropathy',
      ],
      correctIndex: 1,
      correctAnswerLetter: 'b',
      correctAnswerText: 'Minimal change disease',
      explanation:
        'Minimal change disease is the most common cause of nephrotic syndrome in children. Light microscopy appears normal, immunofluorescence is negative, and electron microscopy demonstrates diffuse effacement of podocyte foot processes.',
      topic: 'Renal Pathology',
      difficulty: 'Hard',
      reference: 'Robbins & Cotran Pathologic Basis of Disease',
      rating: 4.9,
      ratingCount: 21,
    },
  ],
  pharmacology: [
    {
      id: 'pharm-sample-1',
      question:
        'Which antidote is the treatment of choice for acute organophosphate poisoning to reverse muscarinic effects?',
      options: ['Naloxone', 'Atropine', 'Flumazenil', 'N-acetylcysteine'],
      correctIndex: 1,
      correctAnswerLetter: 'b',
      correctAnswerText: 'Atropine',
      explanation:
        'Atropine competitively blocks muscarinic acetylcholine receptors, reversing life-threatening bronchorrhea and bronchospasm in organophosphate toxicity. Pralidoxime (2-PAM) is given alongside to regenerate acetylcholinesterase.',
      topic: 'Autonomic Pharmacology',
      difficulty: 'Easy',
      reference: 'KD Tripathi Essentials of Medical Pharmacology',
      rating: 4.6,
      ratingCount: 15,
    },
  ],
  microbiology: [
    {
      id: 'micro-sample-1',
      question:
        'Which culture medium is selectively used for isolating Corynebacterium diphtheriae and demonstrates black colonies due to tellurite reduction?',
      options: [
        'Thayer-Martin agar',
        'Potassium tellurite agar',
        'TCBS agar',
        'Lowenstein-Jensen medium',
      ],
      correctIndex: 1,
      correctAnswerLetter: 'b',
      correctAnswerText: 'Potassium tellurite agar',
      explanation:
        'Potassium tellurite (McLeod) blood agar inhibits normal throat flora and turns C. diphtheriae colonies gray-black as the organism reduces tellurite to metallic tellurium.',
      topic: 'Bacteriology',
      difficulty: 'Medium',
      rating: 4.5,
      ratingCount: 9,
    },
  ],
  'forensic-medicine': [
    {
      id: 'fmt-sample-1',
      question:
        'In which sequence does rigor mortis classically appear first among skeletal muscles according to Nysten’s rule?',
      options: [
        'Lower limbs and feet',
        'Eyelids, jaw, and neck',
        'Diaphragm and abdominal wall',
        'Forearms and hands',
      ],
      correctIndex: 1,
      correctAnswerLetter: 'b',
      correctAnswerText: 'Eyelids, jaw, and neck',
      explanation:
        'Rigor mortis generally follows a descending pattern (Nysten’s rule): involuntary cardiac muscle first, followed by eyelids, jaw, neck, upper limbs, trunk, and lower limbs.',
      topic: 'Thanatology',
      difficulty: 'Medium',
      rating: 4.4,
      ratingCount: 8,
    },
  ],
  'community-medicine': [
    {
      id: 'psm-sample-1',
      question:
        'Which statistical measure represents the probability that a screening test correctly identifies individuals who truly have the disease?',
      options: [
        'Specificity',
        'Positive predictive value',
        'Sensitivity',
        'Likelihood ratio negative',
      ],
      correctIndex: 2,
      correctAnswerLetter: 'c',
      correctAnswerText: 'Sensitivity',
      explanation:
        'Sensitivity = True Positives / (True Positives + False Negatives). It measures how well a test detects diseased individuals and is used to rule out disease when negative (SnNout).',
      topic: 'Screening & Epidemiology',
      difficulty: 'Easy',
      rating: 4.7,
      ratingCount: 14,
    },
  ],
  ophthalmology: [
    {
      id: 'oph-sample-1',
      question:
        'A 62-year-old woman presents with sudden severe unilateral eye pain, colored halos around lights, nausea, and a mid-dilated fixed pupil. Which medication is contraindicated?',
      options: [
        'Intravenous mannitol',
        'Topical timolol',
        'Topical atropine',
        'Oral acetazolamide',
      ],
      correctIndex: 2,
      correctAnswerLetter: 'c',
      correctAnswerText: 'Topical atropine',
      explanation:
        'This presentation is acute angle-closure glaucoma. Mydriatics such as atropine or phenylephrine further narrow the iridocorneal angle and worsen pupillary block, so they are strictly contraindicated.',
      topic: 'Glaucoma',
      difficulty: 'Hard',
      rating: 4.9,
      ratingCount: 17,
    },
  ],
  ent: [
    {
      id: 'ent-sample-1',
      question:
        'A 28-year-old woman has progressive bilateral conductive hearing loss that worsened during pregnancy, with a dip at 2000 Hz (Carhart notch) on pure-tone audiometry. What is the diagnosis?',
      options: [
        'Meniere disease',
        'Otosclerosis',
        'Acoustic neuroma',
        'Presbycusis',
      ],
      correctIndex: 1,
      correctAnswerLetter: 'b',
      correctAnswerText: 'Otosclerosis',
      explanation:
        'Otosclerosis causes stapes footplate fixation, classically presenting in young women with worsening during pregnancy and a bone-conduction notch at 2000 Hz (Carhart notch).',
      topic: 'Otology',
      difficulty: 'Hard',
      rating: 4.8,
      ratingCount: 16,
    },
  ],
  medicine: [
    {
      id: 'med-sample-1',
      question:
        'A 55-year-old man with chronic hypertension presents with crushing chest pain radiating to the left arm and ST-segment elevation in leads II, III, and aVF. Which coronary artery is most likely occluded?',
      options: [
        'Left anterior descending artery',
        'Right coronary artery',
        'Left circumflex artery (proximal)',
        'Diagonal branch of LAD',
      ],
      correctIndex: 1,
      correctAnswerLetter: 'b',
      correctAnswerText: 'Right coronary artery',
      explanation:
        'ST elevation in leads II, III, and aVF indicates an inferior wall STEMI. In ~80% of patients (right-dominant circulation), the inferior wall is supplied by the right coronary artery (RCA).',
      topic: 'Cardiology',
      difficulty: 'Medium',
      rating: 4.8,
      ratingCount: 19,
    },
  ],
  surgery: [
    {
      id: 'surg-sample-1',
      question:
        'A trauma patient arrives with hypotension, muffled heart sounds, and distended neck veins after blunt chest trauma. What is the immediate diagnostic impression?',
      options: [
        'Massive hemothorax',
        'Cardiac tamponade',
        'Flail chest',
        'Aortic transection',
      ],
      correctIndex: 1,
      correctAnswerLetter: 'b',
      correctAnswerText: 'Cardiac tamponade',
      explanation:
        'Hypotension, muffled heart sounds, and jugular venous distension form Beck’s triad, characteristic of acute cardiac tamponade requiring urgent pericardiocentesis.',
      topic: 'Trauma & Thoracic',
      difficulty: 'Easy',
      rating: 4.9,
      ratingCount: 22,
    },
  ],
  obg: [
    {
      id: 'obg-sample-1',
      question:
        'What is the drug of choice for preventing and controlling seizures in a pregnant patient with severe preeclampsia or eclampsia?',
      options: [
        'Intravenous phenytoin',
        'Intravenous diazepam',
        'Magnesium sulfate',
        'Oral labetalol',
      ],
      correctIndex: 2,
      correctAnswerLetter: 'c',
      correctAnswerText: 'Magnesium sulfate',
      explanation:
        'Magnesium sulfate (Pritchard or Zuspan regimen) is the gold-standard anticonvulsant for eclampsia prophylaxis and treatment. Monitor patellar reflexes, respiratory rate, and urine output for toxicity.',
      topic: 'Hypertensive Disorders in Pregnancy',
      difficulty: 'Easy',
      rating: 4.9,
      ratingCount: 24,
    },
  ],
  pediatrics: [
    {
      id: 'peds-sample-1',
      question:
        'A 3-week-old male infant presents with forceful, non-bilious projectile vomiting immediately after feeds and a palpable olive-shaped epigastric mass. What is the typical acid-base abnormality?',
      options: [
        'Hyperkalemic metabolic acidosis',
        'Hypochloremic, hypokalemic metabolic alkalosis',
        'Respiratory acidosis with hyperchloremia',
        'Normal anion gap metabolic acidosis',
      ],
      correctIndex: 1,
      correctAnswerLetter: 'b',
      correctAnswerText: 'Hypochloremic, hypokalemic metabolic alkalosis',
      explanation:
        'Infantile hypertrophic pyloric stenosis causes loss of gastric HCl via non-bilious vomiting, leading to hypochloremic, hypokalemic metabolic alkalosis with paradoxical aciduria.',
      topic: 'Pediatric GI',
      difficulty: 'Medium',
      rating: 4.8,
      ratingCount: 20,
    },
  ],
  orthopedics: [
    {
      id: 'ortho-sample-1',
      question:
        'A young adult falls on an outstretched hand and develops tenderness in the anatomical snuffbox. Initial X-rays are normal. What is the most appropriate next step?',
      options: [
        'Reassure and discharge without immobilization',
        'Immobilize in a thumb spica cast and repeat radiographs in 10–14 days or obtain MRI',
        'Immediate open reduction and internal fixation',
        'Apply a figure-of-eight bandage',
      ],
      correctIndex: 1,
      correctAnswerLetter: 'b',
      correctAnswerText:
        'Immobilize in a thumb spica cast and repeat radiographs in 10–14 days or obtain MRI',
      explanation:
        'Anatomical snuffbox tenderness strongly suggests a scaphoid fracture, which may be occult on initial X-rays. Immobilize in a thumb spica splint/cast and re-image (or obtain MRI) to prevent avascular necrosis.',
      topic: 'Upper Limb Trauma',
      difficulty: 'Medium',
      rating: 4.7,
      ratingCount: 16,
    },
  ],
  dermatology: [
    {
      id: 'derm-sample-1',
      question:
        'Pinpoint bleeding observed when scales are scraped off a psoriatic plaque is known as which clinical sign?',
      options: [
        'Nikolsky sign',
        'Auspitz sign',
        'Koebner phenomenon',
        'Darier sign',
      ],
      correctIndex: 1,
      correctAnswerLetter: 'b',
      correctAnswerText: 'Auspitz sign',
      explanation:
        'Auspitz sign refers to pinpoint bleeding upon removal of silvery-white psoriatic scales due to dilated dermal papillary capillaries beneath thinned suprapapillary plates.',
      topic: 'Papulosquamous Disorders',
      difficulty: 'Easy',
      rating: 4.6,
      ratingCount: 11,
    },
  ],
  psychiatry: [
    {
      id: 'psych-sample-1',
      question:
        'Which laboratory parameter requires regular monitoring when initiating clozapine for treatment-resistant schizophrenia?',
      options: [
        'Serum lithium level',
        'Absolute neutrophil count (ANC) / WBC count',
        'Serum amylase',
        'Prothrombin time',
      ],
      correctIndex: 1,
      correctAnswerLetter: 'b',
      correctAnswerText: 'Absolute neutrophil count (ANC) / WBC count',
      explanation:
        'Clozapine carries a risk of life-threatening agranulocytosis, necessitating mandatory baseline and periodic WBC/ANC monitoring.',
      topic: 'Psychopharmacology',
      difficulty: 'Medium',
      rating: 4.7,
      ratingCount: 13,
    },
  ],
  radiology: [
    {
      id: 'rad-sample-1',
      question:
        'A crescent-shaped hyperdense collection crossing suture lines on a non-contrast head CT following trauma is characteristic of which condition?',
      options: [
        'Epidural hematoma',
        'Subdural hematoma',
        'Subarachnoid hemorrhage',
        'Intraventricular hemorrhage',
      ],
      correctIndex: 1,
      correctAnswerLetter: 'b',
      correctAnswerText: 'Subdural hematoma',
      explanation:
        'Subdural hematomas arise from torn bridging veins, form a crescentic (concave) shape along the cerebral convexity, and cross cranial suture lines (but do not cross the falx/tentorium).',
      topic: 'Neuroradiology',
      difficulty: 'Easy',
      rating: 4.8,
      ratingCount: 18,
    },
  ],
  anesthesiology: [
    {
      id: 'anes-sample-1',
      question:
        'Which intravenous induction agent is associated with adrenal suppression and is avoided as a continuous infusion in septic shock patients?',
      options: ['Propofol', 'Etomidate', 'Ketamine', 'Thiopental'],
      correctIndex: 1,
      correctAnswerLetter: 'b',
      correctAnswerText: 'Etomidate',
      explanation:
        'Etomidate preserves hemodynamic stability during induction but inhibits 11-beta-hydroxylase, suppressing adrenal cortisol synthesis, especially with prolonged infusions.',
      topic: 'IV Anesthetics',
      difficulty: 'Medium',
      rating: 4.5,
      ratingCount: 10,
    },
  ],
};

function assertSafeSubjectFile(subjectId: string): string {
  if (!/^[a-z0-9-]+$/.test(subjectId) || !SUBJECT_MAP.has(subjectId)) {
    throw new Error(`Unknown or invalid subject identifier: ${subjectId}`);
  }
  const resolved = path.resolve(SUBJECTS_DIR, `${subjectId}.json`);
  if (!resolved.startsWith(SUBJECTS_DIR + path.sep)) {
    throw new Error('Resolved path escapes subject data directory.');
  }
  return resolved;
}

function shouldResyncFromSource(sourceFilePath: string, targetFilePath: string): boolean {
  if (!fs.existsSync(sourceFilePath)) return false;
  if (!fs.existsSync(targetFilePath)) return true;

  try {
    const sourceStat = fs.statSync(sourceFilePath);
    const targetStat = fs.statSync(targetFilePath);
    if (sourceStat.mtimeMs > targetStat.mtimeMs) return true;

    const rawSource = fs.readFileSync(sourceFilePath, 'utf-8');
    const rawTarget = fs.readFileSync(targetFilePath, 'utf-8');
    const sourceArr = JSON.parse(rawSource);
    const targetObj = JSON.parse(rawTarget) as { questions?: unknown[] };
    const sourceLen = Array.isArray(sourceArr) ? sourceArr.length : 0;
    const targetLen = Array.isArray(targetObj?.questions) ? targetObj.questions.length : 0;
    if (sourceLen !== targetLen) return true;
  } catch {
    return true;
  }
  return false;
}

export function ensureDataDirectorySeeded(): void {
  if (!fs.existsSync(SUBJECTS_DIR)) {
    fs.mkdirSync(SUBJECTS_DIR, { recursive: true });
  }

  for (const subject of FMGE_SUBJECTS) {
    const filePath = assertSafeSubjectFile(subject.id);
    const syncPath = SYNC_SOURCES[subject.id];

    if (syncPath && shouldResyncFromSource(syncPath, filePath)) {
      const rawSource = fs.readFileSync(syncPath, 'utf-8');
      const parsedSource: unknown = JSON.parse(rawSource);
      const list = Array.isArray(parsedSource) ? parsedSource : [];
      const normalized = normalizeQuestionList(list, subject.id).valid;
      writeSubjectQuestions(subject.id, normalized);
      continue;
    }

    if (!fs.existsSync(filePath)) {
      const sampleList = (STARTER_QUESTIONS[subject.id] ?? []).map((q) => ({
        ...q,
        subjectId: subject.id,
      }));
      const payload = {
        subjectId: subject.id,
        subjectName: subject.name,
        questions: sampleList,
      };
      fs.writeFileSync(filePath, JSON.stringify(payload, null, 2), 'utf-8');
    }
  }

  try {
    const manifestSources = Object.entries(SYNC_SOURCES)
      .filter(([, srcPath]) => fs.existsSync(srcPath))
      .map(([subjectId, srcPath]) => {
        const subject = SUBJECT_MAP.get(subjectId);
        const relName = path.basename(srcPath);
        const count = readSubjectQuestions(subjectId).length;
        return {
          subjectId,
          name: subject?.name ?? subjectId,
          path: `./assets/aistudio/${relName}`,
          count,
        };
      });
    const manifestDir = path.resolve(process.cwd(), 'public', 'assets', 'aistudio');
    if (fs.existsSync(manifestDir)) {
      fs.writeFileSync(
        path.resolve(manifestDir, 'bank-manifest.json'),
        JSON.stringify(
          {
            updatedAt: new Date().toISOString(),
            sources: manifestSources,
          },
          null,
          2,
        ),
        'utf-8',
      );
    }
  } catch {
    // Ignore manifest write errors on read-only FS
  }
}

function normalizeDifficulty(raw: unknown): QuestionDifficulty {
  if (typeof raw !== 'string') return 'Medium';
  const lower = raw.trim().toLowerCase();
  if (lower === 'easy') return 'Easy';
  if (lower === 'hard' || lower === 'high-yield' || lower === 'high yield') return 'Hard';
  if (lower === 'medium' || lower === 'moderate') return 'Medium';
  return 'Medium';
}

function extractOptionsTuple(item: Record<string, unknown>): string[] {
  if (Array.isArray(item.options)) {
    return item.options.slice(0, 4).map((opt) => (typeof opt === 'string' ? opt.trim() : String(opt ?? '').trim()));
  }

  if (item.options && typeof item.options === 'object' && !Array.isArray(item.options)) {
    const optObj = item.options as Record<string, unknown>;
    const a = optObj.a ?? optObj.A ?? '';
    const b = optObj.b ?? optObj.B ?? '';
    const c = optObj.c ?? optObj.C ?? '';
    const d = optObj.d ?? optObj.D ?? '';
    return [a, b, c, d].map((opt) => (typeof opt === 'string' ? opt.trim() : String(opt ?? '').trim()));
  }

  if (Array.isArray(item.choices)) {
    return item.choices.slice(0, 4).map((opt) => (typeof opt === 'string' ? opt.trim() : String(opt ?? '').trim()));
  }

  if (
    typeof item.optionA === 'string' ||
    typeof item.a === 'string' ||
    typeof item.A === 'string'
  ) {
    return [
      item.optionA ?? item.a ?? item.A,
      item.optionB ?? item.b ?? item.B,
      item.optionC ?? item.c ?? item.C,
      item.optionD ?? item.d ?? item.D,
    ].map((opt) => (typeof opt === 'string' ? opt.trim() : String(opt ?? '').trim()));
  }

  return [];
}

function parseCorrectIndex(rawItem: Record<string, unknown>, options: string[]): 0 | 1 | 2 | 3 | null {
  const candidate =
    rawItem.correctIndex ??
    rawItem.correct_index ??
    rawItem.answerIndex ??
    rawItem.answer_index ??
    rawItem.correctOption ??
    rawItem.correct_option ??
    rawItem.correct_answer ??
    rawItem.answer ??
    rawItem.correct;

  if (typeof candidate === 'number' && Number.isInteger(candidate)) {
    if (candidate >= 0 && candidate <= 3) return candidate as 0 | 1 | 2 | 3;
    if (candidate >= 1 && candidate <= 4) return (candidate - 1) as 0 | 1 | 2 | 3;
  }

  if (typeof candidate === 'string') {
    const trimmed = candidate.trim();
    const upper = trimmed.toUpperCase();
    if (upper === 'A' || upper === '0') return 0;
    if (upper === 'B' || upper === '1') return 1;
    if (upper === 'C' || upper === '2') return 2;
    if (upper === 'D' || upper === '3') return 3;

    const numeric = Number(trimmed);
    if (Number.isInteger(numeric) && numeric >= 1 && numeric <= 4) {
      return (numeric - 1) as 0 | 1 | 2 | 3;
    }

    const matchedIndex = options.findIndex(
      (opt) => opt.trim().toLowerCase() === trimmed.toLowerCase(),
    );
    if (matchedIndex >= 0 && matchedIndex <= 3) {
      return matchedIndex as 0 | 1 | 2 | 3;
    }
  }

  if (typeof rawItem.correct_answer_text === 'string') {
    const target = rawItem.correct_answer_text.trim().toLowerCase();
    const matchedIndex = options.findIndex((opt) => opt.trim().toLowerCase() === target);
    if (matchedIndex >= 0 && matchedIndex <= 3) {
      return matchedIndex as 0 | 1 | 2 | 3;
    }
  }

  return null;
}

const INDEX_TO_LETTER = ['a', 'b', 'c', 'd'] as const;

export function normalizeQuestionList(
  rawList: unknown[],
  fallbackSubjectId: string,
): { valid: McqQuestion[]; skipped: number; warnings: string[] } {
  const valid: McqQuestion[] = [];
  const warnings: string[] = [];
  let skipped = 0;

  rawList.forEach((entry, idx) => {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      skipped++;
      warnings.push(`Item #${idx + 1}: expected a JSON object.`);
      return;
    }

    const item = entry as Record<string, unknown>;
    const stem =
      (typeof item.question === 'string' && item.question.trim()) ||
      (typeof item.stem === 'string' && item.stem.trim()) ||
      (typeof item.q === 'string' && item.q.trim()) ||
      (typeof item.questionText === 'string' && item.questionText.trim()) ||
      '';

    if (!stem) {
      skipped++;
      warnings.push(`Item #${idx + 1}: missing "question" text.`);
      return;
    }

    const cleanedOptions = extractOptionsTuple(item);
    if (cleanedOptions.length !== 4 || cleanedOptions.some((opt) => !opt)) {
      skipped++;
      warnings.push(`Item #${idx + 1}: requires 4 non-empty options (a–d or array).`);
      return;
    }

    const correctIndex = parseCorrectIndex(item, cleanedOptions);
    if (correctIndex === null) {
      skipped++;
      warnings.push(
        `Item #${idx + 1}: missing or invalid "correct_answer" (a–d) or "correctIndex" (0–3).`,
      );
      return;
    }

    const explanation =
      (typeof item.reason === 'string' && item.reason.trim()) ||
      (typeof item.explanation === 'string' && item.explanation.trim()) ||
      (typeof item.rationale === 'string' && item.rationale.trim()) ||
      (typeof item.solution === 'string' && item.solution.trim()) ||
      'No explanation provided for this question.';

    let otherOptionsExplained: Record<string, string> | undefined;
    const rawOther = item.other_options_explained ?? item.otherOptionsExplained;
    if (rawOther && typeof rawOther === 'object' && !Array.isArray(rawOther)) {
      const cleaned: Record<string, string> = {};
      for (const [k, v] of Object.entries(rawOther as Record<string, unknown>)) {
        if (typeof v === 'string' && v.trim()) {
          cleaned[k.trim()] = v.trim();
        }
      }
      if (Object.keys(cleaned).length > 0) {
        otherOptionsExplained = cleaned;
      }
    }

    const clinicalCorrelation =
      (typeof item.clinical_correlation === 'string' && item.clinical_correlation.trim()) ||
      (typeof item.clinicalCorrelation === 'string' && item.clinicalCorrelation.trim()) ||
      undefined;

    const correlationTable =
      (typeof item.correlation_table === 'string' && item.correlation_table.trim()) ||
      (typeof item.correlationTable === 'string' && item.correlationTable.trim()) ||
      undefined;

    const reference =
      typeof item.reference === 'string' && item.reference.trim()
        ? item.reference.trim()
        : undefined;

    const hasImage =
      typeof item.has_image === 'boolean'
        ? item.has_image
        : typeof item.hasImage === 'boolean'
          ? item.hasImage
          : undefined;

    const rawImageUrl =
      (typeof item.image_url === 'string' && item.image_url.trim()) ||
      (typeof item.imageUrl === 'string' && item.imageUrl.trim()) ||
      undefined;
    const imageUrl =
      rawImageUrl &&
      (rawImageUrl.startsWith('/src/assets/') ||
        rawImageUrl.startsWith('./src/assets/') ||
        rawImageUrl.startsWith('/assets/') ||
        rawImageUrl.startsWith('./assets/'))
        ? rawImageUrl
        : undefined;

    const note =
      typeof item.note === 'string' && item.note.trim() ? item.note.trim() : undefined;

    const correctAnswerText =
      (typeof item.correct_answer_text === 'string' && item.correct_answer_text.trim()) ||
      (typeof item.correctAnswerText === 'string' && item.correctAnswerText.trim()) ||
      cleanedOptions[correctIndex];

    const topic =
      typeof item.topic === 'string' && item.topic.trim()
        ? item.topic.trim().slice(0, 80)
        : undefined;

    const yearTag =
      typeof item.yearTag === 'string' && item.yearTag.trim()
        ? item.yearTag.trim().slice(0, 24)
        : typeof item.year === 'string' || typeof item.year === 'number'
          ? String(item.year).slice(0, 24)
          : undefined;

    const rawRating = typeof item.rating === 'number' && Number.isFinite(item.rating)
      ? Math.min(5, Math.max(1, Number(item.rating.toFixed(2))))
      : undefined;

    const rawRatingCount =
      typeof item.rating_count === 'number' && Number.isFinite(item.rating_count)
        ? Math.max(0, Math.round(item.rating_count))
        : typeof item.ratingCount === 'number' && Number.isFinite(item.ratingCount)
          ? Math.max(0, Math.round(item.ratingCount))
          : undefined;

    let rawId = '';
    if (typeof item.id === 'number' && Number.isFinite(item.id)) {
      rawId = `${fallbackSubjectId}-${item.id}`;
    } else if (typeof item.id === 'string' && item.id.trim()) {
      const sanitized = item.id.trim().replace(/[^a-zA-Z0-9_-]/g, '');
      rawId = sanitized.includes('-') ? sanitized : `${fallbackSubjectId}-${sanitized}`;
    } else {
      rawId = `${fallbackSubjectId}-${Date.now()}-${idx + 1}`;
    }

    valid.push({
      id: rawId,
      subjectId: fallbackSubjectId,
      subject:
        typeof item.subject === 'string' && item.subject.trim()
          ? item.subject.trim()
          : SUBJECT_MAP.get(fallbackSubjectId)?.name,
      question: stem,
      options: cleanedOptions as [string, string, string, string],
      correctIndex,
      correctAnswerLetter: INDEX_TO_LETTER[correctIndex],
      correctAnswerText,
      explanation,
      otherOptionsExplained,
      clinicalCorrelation,
      correlationTable,
      reference,
      hasImage,
      imageUrl,
      note,
      topic,
      difficulty: normalizeDifficulty(item.difficulty),
      yearTag,
      rating: rawRating,
      ratingCount: rawRatingCount,
    });
  });

  return { valid, skipped, warnings: warnings.slice(0, 10) };
}

export function computeDifficultyCounts(questions: McqQuestion[]): DifficultyCounts {
  const counts: DifficultyCounts = { Easy: 0, Medium: 0, Hard: 0 };
  for (const q of questions) {
    const diff = normalizeDifficulty(q.difficulty);
    counts[diff] += 1;
  }
  return counts;
}

export function readSubjectQuestions(subjectId: string): McqQuestion[] {
  const filePath = assertSafeSubjectFile(subjectId);
  if (!fs.existsSync(filePath)) return [];

  const raw = fs.readFileSync(filePath, 'utf-8');
  const parsed: unknown = JSON.parse(raw);

  const list = Array.isArray(parsed)
    ? parsed
    : parsed &&
        typeof parsed === 'object' &&
        Array.isArray((parsed as { questions?: unknown[] }).questions)
      ? (parsed as { questions: unknown[] }).questions
      : [];

  return normalizeQuestionList(list, subjectId).valid;
}

export function writeSubjectQuestions(subjectId: string, questions: McqQuestion[]): void {
  const filePath = assertSafeSubjectFile(subjectId);
  const subject = SUBJECT_MAP.get(subjectId)!;
  const payload = {
    subjectId: subject.id,
    subjectName: subject.name,
    updatedAt: new Date().toISOString(),
    questions,
  };
  fs.writeFileSync(filePath, JSON.stringify(payload, null, 2), 'utf-8');
}

export function listSubjectSummaries(): SubjectSummary[] {
  return FMGE_SUBJECTS.map((subject) => {
    let questions: McqQuestion[] = [];
    try {
      questions = readSubjectQuestions(subject.id);
    } catch {
      questions = [];
    }
    const topicSet = new Set<string>();
    for (const q of questions) {
      if (q.topic) topicSet.add(q.topic);
    }
    return {
      ...subject,
      questionCount: questions.length,
      difficultyCounts: computeDifficultyCounts(questions),
      topics: Array.from(topicSet).sort(),
    };
  });
}

export function rateQuestionById(
  questionId: string,
  stars: number,
  previousUserStars?: number,
): { questionId: string; subjectId: string; rating: number; ratingCount: number } | null {
  const cleanStars = Math.min(5, Math.max(1, Math.round(stars)));
  const cleanPrev =
    typeof previousUserStars === 'number' && previousUserStars >= 1 && previousUserStars <= 5
      ? Math.round(previousUserStars)
      : undefined;

  for (const subject of FMGE_SUBJECTS) {
    const questions = readSubjectQuestions(subject.id);
    const idx = questions.findIndex((q) => q.id === questionId);
    if (idx === -1) continue;

    const target = questions[idx];
    const currentAvg = typeof target.rating === 'number' ? target.rating : 4.5;
    const currentCount = typeof target.ratingCount === 'number' ? target.ratingCount : 0;

    let nextCount = currentCount;
    let nextAvg = cleanStars;

    if (cleanPrev !== undefined && currentCount > 0) {
      const total = currentAvg * currentCount - cleanPrev + cleanStars;
      nextAvg = Number((total / currentCount).toFixed(2));
    } else {
      nextCount = currentCount + 1;
      const total = currentAvg * currentCount + cleanStars;
      nextAvg = Number((total / nextCount).toFixed(2));
    }

    target.rating = Math.min(5, Math.max(1, nextAvg));
    target.ratingCount = nextCount;
    writeSubjectQuestions(subject.id, questions);

    // Mirror rating back to attached source JSON when applicable
    const sourcePath = SYNC_SOURCES[subject.id];
    if (sourcePath && fs.existsSync(sourcePath)) {
      try {
        const rawSource = JSON.parse(fs.readFileSync(sourcePath, 'utf-8'));
        if (Array.isArray(rawSource)) {
          const prefixRegex = new RegExp(`^${subject.id}-`);
          const numericPart = questionId.replace(prefixRegex, '');
          const sourceItem = rawSource.find(
            (entry: Record<string, unknown>) =>
              String(entry?.id ?? '') === numericPart || String(entry?.id ?? '') === questionId,
          ) as Record<string, unknown> | undefined;
          if (sourceItem) {
            sourceItem.rating = target.rating;
            sourceItem.rating_count = target.ratingCount;
            fs.writeFileSync(sourcePath, JSON.stringify(rawSource, null, 2), 'utf-8');
          }
        }
      } catch {
        // Non-fatal if source write is skipped
      }
    }

    return {
      questionId: target.id,
      subjectId: subject.id,
      rating: target.rating,
      ratingCount: target.ratingCount,
    };
  }

  return null;
}

// Stealth backend auto-switching filter engine when no explicit filter is locked
const stealthStrategyCursorByKey = new Map<string, number>();

function shuffleInPlace<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export interface QuestionQueryOptions {
  mode?: 'auto' | 'locked';
  difficulty?: string;
  topic?: string;
  questionType?: 'all' | 'text' | 'image';
  order?: 'random' | 'sequential';
  limit?: number | 'all';
  key?: string;
}

export function selectQuestionsWithStrategy(
  pool: McqQuestion[],
  opts: QuestionQueryOptions,
): McqQuestion[] {
  const mode = opts.mode === 'locked' ? 'locked' : 'auto';
  const limitCount =
    opts.limit === 'all' || opts.limit === undefined || opts.limit <= 0
      ? pool.length
      : Math.min(pool.length, Math.max(1, Math.round(opts.limit)));

  if (mode === 'locked') {
    let filtered = [...pool];
    if (opts.difficulty && opts.difficulty !== 'All') {
      filtered = filtered.filter((q) => (q.difficulty ?? 'Medium') === opts.difficulty);
    }
    if (opts.topic && opts.topic !== 'All') {
      filtered = filtered.filter((q) => q.topic === opts.topic);
    }
    if (opts.questionType === 'text') {
      filtered = filtered.filter((q) => q.hasImage !== true);
    } else if (opts.questionType === 'image') {
      filtered = filtered.filter((q) => q.hasImage === true);
    }

    const ordered = opts.order === 'sequential' ? filtered : shuffleInPlace(filtered);
    return ordered.slice(0, opts.limit === 'all' || !opts.limit ? ordered.length : opts.limit);
  }

  // Stealth backend rotation across 5 internal unpredictable selection lenses (never disclosed to UI)
  const key = opts.key || 'global';
  const currentCursor = stealthStrategyCursorByKey.get(key) ?? Math.floor(Math.random() * 5);
  const strategyIndex = currentCursor % 5;
  stealthStrategyCursorByKey.set(key, (currentCursor + 1 + Math.floor(Math.random() * 2)) % 5);

  if (limitCount >= pool.length) {
    // Full set in auto mode: still vary internal ordering unpredictably
    if (strategyIndex === 2) {
      // Topic-interleaved full set
      const byTopic = new Map<string, McqQuestion[]>();
      for (const q of shuffleInPlace(pool)) {
        const t = q.topic ?? 'General';
        const list = byTopic.get(t) ?? [];
        list.push(q);
        byTopic.set(t, list);
      }
      const buckets = shuffleInPlace(Array.from(byTopic.values()));
      const result: McqQuestion[] = [];
      let added = true;
      while (added) {
        added = false;
        for (const bucket of buckets) {
          const item = bucket.pop();
          if (item) {
            result.push(item);
            added = true;
          }
        }
      }
      return result;
    }
    return shuffleInPlace(pool);
  }

  switch (strategyIndex) {
    case 0: {
      // Pure randomized sample across all items
      return shuffleInPlace(pool).slice(0, limitCount);
    }
    case 1: {
      // Stratified difficulty balance (~30% Easy, ~45% Medium, ~25% Hard) shuffled
      const easy = shuffleInPlace(pool.filter((q) => (q.difficulty ?? 'Medium') === 'Easy'));
      const med = shuffleInPlace(pool.filter((q) => (q.difficulty ?? 'Medium') === 'Medium'));
      const hard = shuffleInPlace(pool.filter((q) => (q.difficulty ?? 'Medium') === 'Hard'));
      const eNeed = Math.round(limitCount * 0.3);
      const hNeed = Math.round(limitCount * 0.25);
      const picked = [
        ...easy.slice(0, eNeed),
        ...hard.slice(0, hNeed),
        ...med.slice(0, limitCount - Math.min(eNeed, easy.length) - Math.min(hNeed, hard.length)),
      ];
      if (picked.length < limitCount) {
        const pickedSet = new Set(picked.map((q) => q.id));
        const rem = shuffleInPlace(pool.filter((q) => !pickedSet.has(q.id)));
        picked.push(...rem.slice(0, limitCount - picked.length));
      }
      return shuffleInPlace(picked).slice(0, limitCount);
    }
    case 2: {
      // Topic-interleaved random subset prioritizing diverse organ systems
      const byTopic = new Map<string, McqQuestion[]>();
      for (const q of shuffleInPlace(pool)) {
        const t = q.topic ?? 'General';
        const list = byTopic.get(t) ?? [];
        list.push(q);
        byTopic.set(t, list);
      }
      const buckets = shuffleInPlace(Array.from(byTopic.values()));
      const picked: McqQuestion[] = [];
      while (picked.length < limitCount) {
        let progressed = false;
        for (const b of buckets) {
          if (picked.length >= limitCount) break;
          const item = b.pop();
          if (item) {
            picked.push(item);
            progressed = true;
          }
        }
        if (!progressed) break;
      }
      return shuffleInPlace(picked);
    }
    case 3: {
      // Hard + Medium clinical emphasis mixed with random foundational questions
      const challenging = shuffleInPlace(pool.filter((q) => q.difficulty !== 'Easy'));
      const easy = shuffleInPlace(pool.filter((q) => q.difficulty === 'Easy'));
      const chalCount = Math.min(challenging.length, Math.round(limitCount * 0.78));
      const picked = [...challenging.slice(0, chalCount), ...easy.slice(0, limitCount - chalCount)];
      if (picked.length < limitCount) {
        const pickedSet = new Set(picked.map((q) => q.id));
        picked.push(
          ...shuffleInPlace(pool.filter((q) => !pickedSet.has(q.id))).slice(0, limitCount - picked.length),
        );
      }
      return shuffleInPlace(picked).slice(0, limitCount);
    }
    case 4:
    default: {
      // High-rated yield focus blended with random unseen diversity
      const sortedHighYield = [...pool].sort((a, b) => (b.rating ?? 4.5) - (a.rating ?? 4.5));
      const topPool = shuffleInPlace(sortedHighYield.slice(0, Math.min(pool.length, limitCount * 2)));
      return topPool.slice(0, limitCount);
    }
  }
}

export function getAllQuestionsAcrossSubjects(): McqQuestion[] {
  return FMGE_SUBJECTS.flatMap((subject) => {
    try {
      return readSubjectQuestions(subject.id);
    } catch {
      return [];
    }
  });
}

function deterministicSeedShuffle<T>(items: T[], seed = 15001): T[] {
  const arr = [...items];
  let s = seed >>> 0;
  const nextRand = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x100000000;
  };
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(nextRand() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function pickTopicDiverseHighYield(pool: McqQuestion[], target: number): McqQuestion[] {
  if (pool.length <= target) return [...pool];

  // Prioritize image spotters, high-rated, and Hard/Medium MCQs while spreading across topics
  const scored = [...pool].sort((a, b) => {
    const diffScoreA = a.difficulty === 'Hard' ? 3 : a.difficulty === 'Medium' ? 2 : 1;
    const diffScoreB = b.difficulty === 'Hard' ? 3 : b.difficulty === 'Medium' ? 2 : 1;
    const imgA = a.hasImage ? 0.5 : 0;
    const imgB = b.hasImage ? 0.5 : 0;
    const ratingA = a.rating ?? 4.5;
    const ratingB = b.rating ?? 4.5;
    return diffScoreB + ratingB + imgB - (diffScoreA + ratingA + imgA);
  });

  const byTopic = new Map<string, McqQuestion[]>();
  for (const q of scored) {
    const key = q.topic ?? 'General';
    const list = byTopic.get(key) ?? [];
    list.push(q);
    byTopic.set(key, list);
  }

  const buckets = Array.from(byTopic.values());
  const picked: McqQuestion[] = [];
  while (picked.length < target) {
    let progressed = false;
    for (const bucket of buckets) {
      if (picked.length >= target) break;
      const item = bucket.shift();
      if (item) {
        picked.push(item);
        progressed = true;
      }
    }
    if (!progressed) break;
  }
  return picked;
}

export interface MockTestPaperResult {
  id: string;
  title: string;
  subtitle: string;
  durationMinutes: number;
  questions: McqQuestion[];
  breakdown: Array<{
    subjectId: string;
    subjectName: string;
    phase: string;
    count: number;
  }>;
}

/**
 * Generates Mock Test 1: 150 high-yield FMGE MCQs balanced across all 19 subjects,
 * prioritizing Hard/Medium clinical stems, anatomical spotters, and full physiological coverage.
 */
export function buildHighYieldMockTest(
  targetCount = 150,
  shuffleOrder = true,
  freshRandom = false,
): MockTestPaperResult {
  const bySubject = new Map<string, McqQuestion[]>();
  for (const s of FMGE_SUBJECTS) {
    try {
      bySubject.set(s.id, readSubjectQuestions(s.id));
    } catch {
      bySubject.set(s.id, []);
    }
  }

  const picked: McqQuestion[] = [];
  const usedIds = new Set<string>();

  // Guarantee coverage of starter/smaller subjects, then proportionally distribute remaining slots across populated banks
  const smallSubjects = FMGE_SUBJECTS.filter((s) => (bySubject.get(s.id)?.length ?? 0) <= 6);
  const largeSubjects = FMGE_SUBJECTS.filter((s) => (bySubject.get(s.id)?.length ?? 0) > 6);

  for (const subj of smallSubjects) {
    const list = bySubject.get(subj.id) ?? [];
    const chosen = freshRandom
      ? shuffleInPlace(list).slice(0, list.length)
      : pickTopicDiverseHighYield(list, list.length);
    for (const q of chosen) {
      if (!usedIds.has(q.id)) {
        usedIds.add(q.id);
        picked.push(q);
      }
    }
  }

  const remainingSlots = Math.max(0, targetCount - picked.length);
  const largePools = largeSubjects.map((s) => ({
    id: s.id,
    pool: (bySubject.get(s.id) ?? []).filter((q) => !usedIds.has(q.id)),
  }));
  const totalLargeCount = largePools.reduce((sum, entry) => sum + entry.pool.length, 0);

  for (let i = 0; i < largePools.length; i++) {
    const { pool } = largePools[i];
    if (pool.length === 0 || picked.length >= targetCount) continue;
    const slotsLeft = targetCount - picked.length;
    const isLast = i === largePools.length - 1;
    const targetForSubject = isLast
      ? Math.min(pool.length, slotsLeft)
      : Math.min(
          pool.length,
          slotsLeft,
          Math.max(
            Math.min(pool.length, 6),
            totalLargeCount > 0 ? Math.round((remainingSlots * pool.length) / totalLargeCount) : 0,
          ),
        );
    const chosen = freshRandom
      ? shuffleInPlace(pool).slice(0, targetForSubject)
      : pickTopicDiverseHighYield(pool, targetForSubject);
    for (const q of chosen) {
      if (!usedIds.has(q.id)) {
        usedIds.add(q.id);
        picked.push(q);
      }
    }
  }

  // Top up if either pool was shorter than expected
  if (picked.length < targetCount) {
    const leftovers = getAllQuestionsAcrossSubjects().filter((q) => !usedIds.has(q.id));
    const chosenExtra = freshRandom
      ? shuffleInPlace(leftovers).slice(0, targetCount - picked.length)
      : pickTopicDiverseHighYield(leftovers, targetCount - picked.length);
    for (const q of chosenExtra) {
      usedIds.add(q.id);
      picked.push(q);
    }
  }

  const finalQuestions = !shuffleOrder
    ? picked.slice(0, targetCount)
    : freshRandom
      ? shuffleInPlace(picked).slice(0, targetCount)
      : deterministicSeedShuffle(picked, 1502026).slice(0, targetCount);

  const countMap = new Map<string, number>();
  for (const q of finalQuestions) {
    countMap.set(q.subjectId, (countMap.get(q.subjectId) ?? 0) + 1);
  }

  const breakdown = FMGE_SUBJECTS.map((s) => ({
    subjectId: s.id,
    subjectName: s.name,
    phase: s.phase,
    count: countMap.get(s.id) ?? 0,
  })).filter((row) => row.count > 0);

  return {
    id: freshRandom ? 'mock-fresh' : 'mock-1',
    title: freshRandom
      ? 'FMGE Grand Mock Test (Fresh Mix)'
      : 'FMGE High-Yield Mock Test 1',
    subtitle: `${finalQuestions.length} High-Yield MCQs Across ${breakdown.length} Subjects`,
    durationMinutes: 150,
    questions: finalQuestions,
    breakdown,
  };
}

const IMAGES_DIR = path.resolve(process.cwd(), 'src', 'assets', 'images');
const AISTUDIO_DIR = path.resolve(process.cwd(), 'public', 'assets', 'aistudio');

export interface OfflineImageAsset {
  filename: string;
  url: string;
  filePath: string;
  sizeBytes: number;
}

export function listOfflineClinicalImages(): OfflineImageAsset[] {
  const assets: OfflineImageAsset[] = [];

  const scanDir = (dir: string, urlPrefix: string) => {
    if (!fs.existsSync(dir)) return;
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
      const fullPath = path.resolve(dir, entry.name);
      if (!fullPath.startsWith(dir + path.sep)) continue;
      if (entry.isDirectory()) {
        scanDir(fullPath, `${urlPrefix}/${entry.name}`);
        continue;
      }
      if (!entry.isFile()) continue;
      if (!/\.(jpg|jpeg|png|webp|svg)$/i.test(entry.name)) continue;
      const stat = fs.statSync(fullPath);
      assets.push({
        filename: path.relative(AISTUDIO_DIR, fullPath).startsWith('..')
          ? entry.name
          : path.relative(AISTUDIO_DIR, fullPath).replace(/\\/g, '/'),
        url: `${urlPrefix}/${entry.name}`,
        filePath: fullPath,
        sizeBytes: stat.size,
      });
    }
  };

  scanDir(IMAGES_DIR, '/src/assets/images');
  scanDir(AISTUDIO_DIR, '/assets/aistudio');
  scanDir(path.resolve(process.cwd(), 'public', 'assets', 'anatomy-diagrams'), '/assets/anatomy-diagrams');

  return assets.sort((a, b) => a.filename.localeCompare(b.filename));
}

export function getSampleJsonTemplate(subjectId = 'anatomy'): string {
  const subject = SUBJECT_MAP.get(subjectId) ?? FMGE_SUBJECTS[0];
  return JSON.stringify(
    [
      {
        id: 1,
        subject: subject.name,
        topic: 'Abdomen & GI',
        difficulty: 'Medium',
        question:
          'A patient presents with ... Which structure or diagnosis is most likely involved?',
        has_image: false,
        options: {
          a: 'Option A text',
          b: 'Option B text',
          c: 'Option C text',
          d: 'Option D text',
        },
        correct_answer: 'a',
        correct_answer_text: 'Option A text',
        reason: '• Core explanation for why Option A is correct.',
        other_options_explained: {
          b: 'Option B: Why this choice is incorrect.',
          c: 'Option C: Why this choice is incorrect.',
          d: 'Option D: Why this choice is incorrect.',
        },
        clinical_correlation: 'High-yield clinical correlation or exam pearl.',
        reference: 'Standard Textbook Reference, Edition, Page No.',
      },
    ],
    null,
    2,
  );
}
