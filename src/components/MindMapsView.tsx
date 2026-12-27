import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, Check, ChevronLeft, ChevronRight, Network, Star, X } from 'lucide-react';
import { biochemistry } from '../data/mindmaps/biochemistry.ts';
import { biochemistryImagesByPage } from '../data/mindmaps/biochemistryImages.ts';

type Raw = { l: string; d?: string; p?: number; k: Raw[] };
type Dot = { id: string; title: string; text: string; group: string; key: boolean; page?: number };
type Topic = { id: string; name: string; dots: Dot[] };
type Chapter = { name: string; topics: Topic[] };

const collect = (n: Raw, id: string, group: string): Dot[] =>
  n.k.length
    ? n.k.flatMap((c, i) => collect(c, `${id}.${i}`, n.l))
    : n.d ? [{ id, title: n.l, text: n.d, group, key: n.d.includes('(Q)'), page: n.p }] : [];

const chapters = (root: Raw, key: string): Chapter[] =>
  root.k.map((ch, c) => {
    const topics = ch.k.filter((s) => s.k.length).map((s) => {
      const i = ch.k.indexOf(s);
      return { id: `${key}.${c}.${i}`, name: s.l, dots: collect(s, `${key}.${c}.${i}`, s.l) };
    });
    const loose = ch.k.flatMap((s, i) => (s.k.length ? [] : collect(s, `${key}.${c}.${i}`, ch.l)));
    if (loose.length) topics.push({ id: `${key}.${c}.more`, name: 'More points', dots: loose });
    return { name: ch.l, topics: topics.filter((t) => t.dots.length) };
  });

// Add a subject's data here to unlock its card.
const SUBJECTS: { name: string; chapters?: Chapter[]; imagesByPage?: Record<number, string[]> }[] = [
  { name: 'Biochemistry', chapters: chapters(biochemistry, 'bio'), imagesByPage: biochemistryImagesByPage },
  ...['Anatomy', 'Physiology', 'Pathology', 'Pharmacology', 'Microbiology', 'Medicine', 'Surgery', 'OBG', 'PSM', 'Pediatrics', 'Forensic medicine'].map((name) => ({ name })),
];

const KEY = 'mindmap-read';
const load = (): string[] => {
  try { return JSON.parse(localStorage.getItem(KEY) || '[]'); } catch { return []; }
};
type Subject = (typeof SUBJECTS)[number];
type Pic = { page: number; src: string };

const picsFor = (subject: Subject | null, pages: (number | undefined)[]): Pic[] =>
  Array.from(new Set(pages.filter((p): p is number => p !== undefined)))
    .sort((a, b) => a - b)
    .flatMap((page) =>
      (subject?.imagesByPage?.[page] ?? []).map((src) => ({ page, src: `${import.meta.env.BASE_URL}${src}` })),
    );

// Consecutive points that share a parent form one branch of the map.
const branches = (dots: Dot[]) =>
  dots.reduce<{ name: string; dots: Dot[] }[]>((out, d) => {
    const last = out[out.length - 1];
    if (last?.name === d.group) last.dots.push(d);
    else out.push({ name: d.group, dots: [d] });
    return out;
  }, []);

const CARD = 'glass-card rounded-2xl';
const MUTED = 'text-slate-500 dark:text-slate-400';

const Progress: React.FC<{ done: number; total: number }> = ({ done, total }) => (
  <span className="mt-2 flex items-center gap-2">
    <span className="flex-1 h-1.5 rounded-full bg-slate-200 dark:bg-white/10 overflow-hidden">
      <span
        className="block h-full rounded-full bg-gradient-to-r from-[#1D4ED8] to-sky-500 transition-all duration-500"
        style={{ width: `${total ? (done / total) * 100 : 0}%` }}
      />
    </span>
    <span className={`text-[11px] font-semibold tabular-nums ${MUTED}`}>{done}/{total}</span>
  </span>
);

const Thumb: React.FC<{ pic: Pic; onOpen: () => void }> = ({ pic, onOpen }) => {
  const [failed, setFailed] = useState(false);
  return (
    <button
      type="button"
      // A failed thumbnail retries on tap.
      onClick={() => (failed ? setFailed(false) : onOpen())}
      className={`${CARD} p-1.5 text-left`}
    >
      <span className="flex aspect-[4/3] items-center justify-center rounded-xl bg-white overflow-hidden">
        {failed ? (
          <span className="text-xs text-slate-500 text-center px-2">Image didn’t load. Tap to retry.</span>
        ) : (
          <img
            src={pic.src}
            alt={`Diagram from page ${pic.page}`}
            loading="lazy"
            decoding="async"
            onError={() => setFailed(true)}
            className="w-full h-full object-contain"
          />
        )}
      </span>
      <span className={`block px-1 pt-1 text-[11px] font-semibold ${MUTED}`}>Page {pic.page}</span>
    </button>
  );
};

// Rendered in <body> so it sits above the app header and bottom navigation.
const Viewer: React.FC<{ pics: Pic[]; start: number; onClose: () => void }> = ({ pics, start, onClose }) => {
  const [i, setI] = useState(start);
  const [zoomed, setZoomed] = useState(false);
  const go = (step: number) => {
    setZoomed(false);
    setI((n) => (n + step + pics.length) % pics.length);
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowLeft') go(-1);
      if (e.key === 'ArrowRight') go(1);
    };
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = overflow;
      window.removeEventListener('keydown', onKey);
    };
  }, []);
  const btn = 'min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-full bg-white/15 text-white';
  return createPortal(
    <div role="dialog" aria-modal="true" aria-label="Diagram viewer" className="fixed inset-0 z-[100] flex flex-col bg-slate-950/95 pt-safe pb-safe">
      <div className="flex items-center justify-between gap-3 px-3 py-2 text-sm text-white">
        <span>Page {pics[i].page} · {i + 1} of {pics.length}</span>
        <button type="button" autoFocus onClick={onClose} aria-label="Close" className={btn}><X className="w-5 h-5" /></button>
      </div>
      <div className="flex-1 min-h-0 overflow-auto flex p-2">
        <img
          src={pics[i].src}
          alt={`Diagram from page ${pics[i].page}`}
          onClick={() => setZoomed(!zoomed)}
          className={`m-auto rounded-lg bg-white ${zoomed ? 'w-[250%] max-w-none cursor-zoom-out' : 'max-w-full max-h-full object-contain cursor-zoom-in'}`}
        />
      </div>
      <div className="flex items-center justify-center gap-4 py-2 text-xs text-white/70">
        {pics.length > 1 && <button type="button" onClick={() => go(-1)} aria-label="Previous diagram" className={btn}><ChevronLeft className="w-5 h-5" /></button>}
        <span>Tap image to {zoomed ? 'fit' : 'zoom'}</span>
        {pics.length > 1 && <button type="button" onClick={() => go(1)} aria-label="Next diagram" className={btn}><ChevronRight className="w-5 h-5" /></button>}
      </div>
    </div>,
    document.body,
  );
};

export const MindMapsView: React.FC = () => {
  const [subject, setSubject] = useState<Subject | null>(null);
  const [topic, setTopic] = useState<Topic | null>(null);
  const [tab, setTab] = useState<'map' | 'diagrams'>('map');
  const [shown, setShown] = useState<string[]>([]);
  const [viewer, setViewer] = useState<{ pics: Pic[]; start: number } | null>(null);
  const [read, setRead] = useState<string[]>(load);
  const top = useRef<HTMLElement>(null);

  useEffect(() => {
    top.current?.scrollIntoView({ block: 'start' });
  }, [subject, topic]);

  const save = (next: string[]) => {
    setRead(next);
    try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* blocked */ }
  };
  const toggleRead = (id: string) => save(read.includes(id) ? read.filter((x) => x !== id) : [...read, id]);
  const reveal = (id: string) => {
    setShown([...shown, id]);
    if (!read.includes(id)) save([...read, id]);
  };
  const count = (dots: Dot[]) => dots.filter((d) => read.includes(d.id)).length;
  const back = () => {
    setTab('map');
    setShown([]);
    if (topic) setTopic(null);
    else setSubject(null);
  };

  const pics = topic ? picsFor(subject, topic.dots.map((d) => d.page)) : [];
  const ready = SUBJECTS.filter((s) => s.chapters);
  const soon = SUBJECTS.filter((s) => !s.chapters);

  return (
    <section ref={top} className="scroll-mt-24 max-w-3xl mx-auto space-y-4 animate-card-enter">
      <header className="glass-panel rounded-2xl p-4 sm:p-6">
        {subject && (
          <button type="button" onClick={back} className="min-h-[44px] -mt-2 pr-4 inline-flex items-center gap-1.5 text-sm font-semibold text-[#1D4ED8] dark:text-sky-400">
            <ArrowLeft className="w-4 h-4" /> {topic ? subject.name : 'All subjects'}
          </button>
        )}
        <h1 className="font-display text-xl sm:text-2xl font-bold text-stone-900 dark:text-white">
          {topic?.name ?? subject?.name ?? 'Mind Maps'}
        </h1>
        {topic ? (
          <Progress done={count(topic.dots)} total={topic.dots.length} />
        ) : subject?.chapters ? (
          <Progress done={count(subject.chapters.flatMap((c) => c.topics.flatMap((t) => t.dots)))} total={subject.chapters.flatMap((c) => c.topics.flatMap((t) => t.dots)).length} />
        ) : (
          <p className={`mt-1 text-sm ${MUTED}`}>High-yield revision maps with diagrams.</p>
        )}
      </header>

      {!subject && (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            {ready.map((s) => {
              const dots = s.chapters!.flatMap((c) => c.topics.flatMap((t) => t.dots));
              return (
                <button key={s.name} type="button" onClick={() => setSubject(s)} className={`${CARD} p-4 text-left hover:border-blue-500`}>
                  <span className="flex items-center gap-3">
                    <span className="w-11 h-11 shrink-0 rounded-xl bg-gradient-to-br from-[#1E3A8A] to-[#1D4ED8] text-white inline-flex items-center justify-center"><Network className="w-5 h-5" /></span>
                    <span className="font-display font-bold text-stone-900 dark:text-white">{s.name}</span>
                    <ChevronRight className={`ml-auto w-5 h-5 ${MUTED}`} />
                  </span>
                  <Progress done={count(dots)} total={dots.length} />
                </button>
              );
            })}
          </div>
          <div className={`${CARD} p-4`}>
            <p className={`text-xs font-semibold ${MUTED}`}>Coming soon</p>
            <p className="mt-2 flex flex-wrap gap-2">
              {soon.map((s) => (
                <span key={s.name} className="glass-inset rounded-lg px-2.5 py-1 text-xs text-slate-600 dark:text-slate-400">{s.name}</span>
              ))}
            </p>
          </div>
        </>
      )}

      {!topic && subject?.chapters?.map((c) => (
        <div key={c.name}>
          <h2 className="mb-2 font-display font-bold text-stone-900 dark:text-white">{c.name}</h2>
          <div className="grid gap-2 sm:grid-cols-2">
            {c.topics.map((t) => (
              <button key={t.id} type="button" onClick={() => setTopic(t)} className={`${CARD} min-h-[44px] p-3 text-left hover:border-blue-500`}>
                <span className="block text-sm font-semibold text-stone-800 dark:text-stone-100">{t.name}</span>
                <Progress done={count(t.dots)} total={t.dots.length} />
              </button>
            ))}
          </div>
        </div>
      ))}

      {topic && (
        <>
          {pics.length > 0 && (
            <div className="glass-tray rounded-xl p-1 grid grid-cols-2 gap-1">
              {(['map', 'diagrams'] as const).map((t) => (
                <button key={t} type="button" onClick={() => setTab(t)} aria-pressed={tab === t}
                  className={`min-h-[40px] rounded-lg text-sm font-semibold ${tab === t ? 'bg-white dark:bg-[#161B22] text-[#1D4ED8] dark:text-sky-400 shadow-sm' : MUTED}`}>
                  {t === 'map' ? 'Mind map' : `Diagrams (${pics.length})`}
                </button>
              ))}
            </div>
          )}

          {tab === 'diagrams' ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {pics.map((p, i) => <Thumb key={p.src} pic={p} onOpen={() => setViewer({ pics, start: i })} />)}
            </div>
          ) : (
            <div>
              <div className="inline-block rounded-2xl bg-gradient-to-r from-[#1E3A8A] to-[#1D4ED8] px-4 py-2.5 text-sm font-bold text-white">{topic.name}</div>
              <ul className="ml-3 border-l-2 border-blue-300 dark:border-blue-800">
                {branches(topic.dots).map((b) => {
                  const branchPics = picsFor(subject, b.dots.map((d) => d.page));
                  return (
                    <li key={b.dots[0].id} className="relative pt-4 pl-4 before:absolute before:left-0 before:top-8 before:w-4 before:border-t-2 before:border-blue-300 dark:before:border-blue-800">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="rounded-xl border border-blue-300 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/50 px-3 py-1.5 text-sm font-bold text-[#1E3A8A] dark:text-sky-300">{b.name}</h3>
                        {branchPics.length > 0 && (
                          <button type="button" onClick={() => setViewer({ pics: branchPics, start: 0 })} className="min-h-[36px] px-2 text-xs font-semibold text-[#1D4ED8] dark:text-sky-400 underline">
                            View diagrams ({branchPics.length})
                          </button>
                        )}
                      </div>
                      <ul className="mt-2 ml-2 space-y-2">
                        {b.dots.map((d) => {
                          const done = read.includes(d.id);
                          const hidden = d.title.trim().endsWith('?') && !shown.includes(d.id);
                          return (
                            <li key={d.id} className={`${CARD} flex items-start gap-1 p-1.5`}>
                              <button type="button" onClick={() => toggleRead(d.id)} aria-pressed={done} aria-label={done ? 'Mark unread' : 'Mark read'}
                                className="shrink-0 w-10 h-10 inline-flex items-center justify-center">
                                <span className={`w-5 h-5 rounded-full border-2 inline-flex items-center justify-center ${done ? 'bg-emerald-500 border-emerald-500 text-white' : 'border-slate-300 dark:border-slate-600'}`}>
                                  {done && <Check className="w-3 h-3" strokeWidth={3} />}
                                </span>
                              </button>
                              <div className="min-w-0 flex-1 py-2 pr-2 text-sm leading-relaxed text-stone-800 dark:text-stone-200 break-words">
                                {d.key && <Star role="img" aria-label="Asked in exams" className="inline w-3.5 h-3.5 mr-1 -mt-0.5 fill-amber-400 text-amber-500" />}
                                {d.title.trim().endsWith('?') ? (
                                  <>
                                    <span className="font-semibold">{d.title}</span>
                                    {hidden ? (
                                      <button type="button" onClick={() => reveal(d.id)} className="block min-h-[36px] text-xs font-semibold text-[#1D4ED8] dark:text-sky-400">Show answer</button>
                                    ) : (
                                      <p className="mt-1 whitespace-pre-line">{d.text}</p>
                                    )}
                                  </>
                                ) : (
                                  <span className="whitespace-pre-line">{d.text}</span>
                                )}
                              </div>
                            </li>
                          );
                        })}
                      </ul>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </>
      )}

      {viewer && <Viewer {...viewer} onClose={() => setViewer(null)} />}
    </section>
  );
};
