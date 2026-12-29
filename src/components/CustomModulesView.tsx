import { useState } from 'react';
import {
  CUSTOM_TEMPLATE_JSON,
  CustomModule,
  exportModuleJson,
  getModuleQuestions,
  parseCustomModules,
} from '../services/customModules.ts';
import { readPack } from '../services/assetPack.ts';
import { McqQuestion } from '../types/fmge.ts';

interface Props {
  modules: CustomModule[];
  onSave: (modules: CustomModule[]) => Promise<void>;
  onDelete: (module: CustomModule) => Promise<void>;
  onPractice: (title: string, questions: McqQuestion[]) => void;
}

function download(fileName: string, content: string) {
  const url = URL.createObjectURL(new Blob([content], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const card =
  'rounded-2xl bg-white dark:bg-[#161B22] border border-slate-200 dark:border-[#262C36] p-4 sm:p-5';
const primary =
  'min-h-[44px] px-4 rounded-xl bg-[#1D4ED8] text-white text-sm font-semibold disabled:opacity-40';
const secondary =
  'min-h-[44px] px-4 rounded-xl border border-slate-300 dark:border-[#303846] text-sm font-semibold';

export default function CustomModulesView({ modules, onSave, onDelete, onPractice }: Props) {
  const [pasted, setPasted] = useState('');
  const [status, setStatus] = useState('');
  const [problems, setProblems] = useState<string[]>([]);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const importSources = async (sources: Array<{ name: string; text: string }>, packProblems: string[] = []) => {
    setBusy(true);
    setStatus('');
    const found: string[] = [...packProblems];
    const current = new Map(modules.map((m) => [m.id, m]));
    const changed = new Map<string, CustomModule>();
    let added = 0;
    let updated = 0;

    for (const source of sources) {
      try {
        const result = parseCustomModules(source.text, [...current.values()], source.name);
        result.modules.forEach((m) => {
          current.set(m.id, m);
          changed.set(m.id, m);
        });
        added += result.added;
        updated += result.updated;
        found.push(...result.problems);
      } catch (err) {
        found.push(`${source.name || 'Pasted text'}: ${(err as Error).message}`);
      }
    }

    try {
      if (changed.size > 0) {
        await onSave([...changed.values()]);
        setStatus(`Saved ${added} new and ${updated} updated questions.`);
        setPasted('');
      } else {
        setStatus('Nothing was imported.');
      }
    } catch {
      setStatus('Your browser could not save the module. Free up storage or leave private mode.');
    }
    setProblems(found);
    setBusy(false);
  };

  return (
    <div className="space-y-4 max-w-3xl mx-auto">
      <div>
        <h1 className="text-xl font-bold">Custom modules</h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Add your own MCQs as JSON. They stay saved on this device.
        </p>
      </div>

      <section className={`${card} space-y-3`}>
        <label className="block text-sm font-semibold">
          Upload a pack (.zip), or JSON files with their images
          <input
            type="file"
            accept=".zip,.json,application/json,image/*"
            multiple
            disabled={busy}
            className="mt-2 block w-full text-sm"
            onChange={async (e) => {
              const input = e.target;
              const files = Array.from(input.files ?? []);
              input.value = '';
              if (files.length === 0) return;
              setBusy(true);
              setStatus('Reading files...');
              try {
                const pack = await readPack(files);
                await importSources(pack.sources, pack.problems);
                if (pack.images) setStatus((s) => `${s} ${pack.images} images attached.`);
              } catch (err) {
                setStatus(`Could not read the files. ${(err as Error).message}`);
                setBusy(false);
              }
            }}
          />
        </label>
        <label className="block text-sm font-semibold">
          Or paste JSON
          <textarea
            value={pasted}
            onChange={(e) => setPasted(e.target.value)}
            rows={8}
            spellCheck={false}
            placeholder={CUSTOM_TEMPLATE_JSON}
            className="mt-2 w-full rounded-xl border border-slate-300 dark:border-[#303846] bg-transparent p-3 font-mono text-xs font-normal"
          />
        </label>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className={primary}
            disabled={busy || !pasted.trim()}
            onClick={() => void importSources([{ name: '', text: pasted }])}
          >
            Save module
          </button>
          <button
            type="button"
            className={secondary}
            onClick={() => download('mcq-module-template.json', CUSTOM_TEMPLATE_JSON)}
          >
            Download template
          </button>
        </div>
        <div role="status" className="text-sm">
          {status}
          {problems.length > 0 && (
            <ul className="mt-2 max-h-40 overflow-y-auto list-disc pl-5 text-rose-700 dark:text-rose-400">
              {problems.map((p, i) => (
                <li key={i}>{p}</li>
              ))}
            </ul>
          )}
        </div>
      </section>

      {modules.length === 0 ? (
        <p className={`${card} text-sm text-center`}>
          No modules yet. Download the template, fill in your questions, then upload it here.
        </p>
      ) : (
        modules.map((module) => {
          const questions = getModuleQuestions(module);
          const title = module.moduleName
            ? `${module.subjectName}: ${module.moduleName}`
            : module.subjectName;
          return (
            <section key={module.id} className={`${card} space-y-3`}>
              <div>
                <h2 className="font-bold break-words">{title}</h2>
                <p className="text-sm text-slate-600 dark:text-slate-400 break-words">
                  {questions.length} questions{module.description ? `. ${module.description}` : ''}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  className={primary}
                  onClick={() => onPractice(title, [...questions].sort(() => Math.random() - 0.5))}
                >
                  Practice
                </button>
                <button
                  type="button"
                  className={secondary}
                  onClick={() => download(`${module.id}.json`, exportModuleJson(module))}
                >
                  Download JSON
                </button>
                <button
                  type="button"
                  className={`${secondary} text-rose-700 dark:text-rose-400`}
                  onClick={() => {
                    if (confirmId !== module.id) return setConfirmId(module.id);
                    setConfirmId(null);
                    void onDelete(module).catch(() => setStatus('Could not delete the module.'));
                  }}
                >
                  {confirmId === module.id ? 'Tap again to delete' : 'Delete'}
                </button>
              </div>
            </section>
          );
        })
      )}
    </div>
  );
}
