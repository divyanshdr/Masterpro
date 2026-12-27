import React, { useMemo, useState } from 'react';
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
const spot = (i: number) => ({
  x: 48 + (i % 4) * 88 + ((i * 29) % 23) - 11,
  y: 44 + Math.floor(i / 4) * 78 + (i % 2) * 22 + ((i * 17) % 13),
});
const CSS = `
.mm{background:radial-gradient(circle at 15% 0,#3b1d6e 0,transparent 45%),radial-gradient(circle at 100% 30%,#06526b 0,transparent 40%),#070818}
.mm-orb{animation:float 5s ease-in-out infinite}
.mm-dot{cursor:pointer;transform-box:fill-box;transform-origin:center;animation:pop .5s cubic-bezier(.2,1.6,.4,1) both}
.mm-dot:focus-visible{outline:2px solid #fff;border-radius:50%}
.mm-flow{stroke-dasharray:3 12;animation:flow 1.6s linear infinite}
.mm-halo{animation:halo 2s ease-in-out infinite}
@keyframes float{50%{transform:translateY(-6px)}}
@keyframes pop{from{opacity:0;transform:scale(0)}}
@keyframes flow{to{stroke-dashoffset:-30}}
@keyframes halo{50%{opacity:.15}}
@media (prefers-reduced-motion:reduce){.mm *{animation:none!important}}
`;

export const MindMapsView: React.FC = () => {
  const [subject, setSubject] = useState<(typeof SUBJECTS)[number] | null>(null);
  const [topic, setTopic] = useState<Topic | null>(null);
  const [at, setAt] = useState<number | null>(null);
  const [list, setList] = useState(false);
  const [zoomSrc, setZoomSrc] = useState<string | null>(null);
  const [read, setRead] = useState<string[]>(load);

  const save = (next: string[]) => {
    setRead(next);
    try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* blocked */ }
  };
  const openDot = (i: number) => {
    setAt(i);
    const id = topic!.dots[i].id;
    if (!read.includes(id)) save([...read, id]);
  };
  const count = (dots: Dot[]) => dots.filter((d) => read.includes(d.id)).length;
  const back = () => { setAt(null); setZoomSrc(null); if (topic) setTopic(null); else setSubject(null); };

  const bar = (dots: Dot[]) => (
    <span className="block mt-2 h-1.5 rounded-full bg-white/10 overflow-hidden">
      <span className="block h-full bg-emerald-400 transition-all duration-500" style={{ width: `${(count(dots) / dots.length) * 100}%` }} />
    </span>
  );
  const dot = at !== null && topic ? topic.dots[at] : null;
  const points = topic?.dots.map((_, i) => spot(i)) ?? [];

  const topicImages = useMemo(() => {
    if (!topic || !subject?.imagesByPage) return [];
    const pages = Array.from(new Set(topic.dots.map((d) => d.page).filter((p): p is number => typeof p === 'number'))).sort((a, b) => a - b);
    const imgs: { page: number; src: string }[] = [];
    for (const p of pages) {
      for (const src of subject.imagesByPage[p] ?? []) {
        imgs.push({ page: p, src });
      }
    }
    return imgs;
  }, [topic, subject]);

  const dotImages = useMemo(() => {
    if (!dot?.page || !subject?.imagesByPage) return [];
    return subject.imagesByPage[dot.page] ?? [];
  }, [dot, subject]);

  return (
    <section className="mm min-h-screen max-w-2xl mx-auto px-4 pt-4 pb-72 text-white md:rounded-3xl">
      <style>{CSS}</style>
      {subject && (
        <button onClick={back} className="min-h-[44px] pr-4 text-cyan-300 font-semibold">Back</button>
      )}
      <h1 className="text-2xl font-bold !text-white">{topic?.name ?? subject?.name ?? 'Choose a subject'}</h1>

      {!subject && (
        <div className="mt-4 grid grid-cols-2 gap-3">
          {SUBJECTS.map((s, i) => (
            <button key={s.name} disabled={!s.chapters} onClick={() => setSubject(s)}
              style={{ animationDelay: `${-i * 0.6}s` }}
              className={`mm-orb min-h-[104px] rounded-3xl border p-3 text-left font-bold ${s.chapters ? 'border-cyan-300 bg-gradient-to-br from-violet-600 to-cyan-600 shadow-[0_0_30px_-6px_#22d3ee]' : 'border-white/10 bg-white/5 text-slate-400'}`}>
              {s.name}
              {s.chapters ? bar(s.chapters.flatMap((c) => c.topics.flatMap((t) => t.dots))) : <span className="block text-xs font-normal">Coming soon</span>}
            </button>
          ))}
        </div>
      )}

      {subject?.chapters && !topic && subject.chapters.map((c) => (
        <div key={c.name} className="mt-5">
          <h2 className="font-bold !text-violet-300">{c.name}</h2>
          {c.topics.map((t) => (
            <button key={t.id} onClick={() => { setTopic(t); window.scrollTo(0, 0); }}
              className="mt-2 w-full rounded-2xl border border-white/10 bg-white/5 p-3 text-left active:scale-[.98] transition-transform">
              <span className="flex justify-between gap-3 text-sm font-semibold">
                <span>{t.name}</span><span className="text-cyan-300 tabular-nums">{count(t.dots)}/{t.dots.length}</span>
              </span>
              {bar(t.dots)}
            </button>
          ))}
        </div>
      ))}

      {topic && (
        <>
          <div className="flex items-center justify-between gap-3 text-sm">
            <span aria-live="polite">{count(topic.dots) === topic.dots.length ? 'Topic complete ✓' : `${count(topic.dots)} of ${topic.dots.length} read`}</span>
            <button onClick={() => setList(!list)} className="min-h-[44px] px-4 rounded-full border border-cyan-400 text-cyan-200">
              {list ? 'Show mesh' : 'Show as list'}
            </button>
          </div>
          {bar(topic.dots)}

          {topicImages.length > 0 && (
            <div className="mt-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-cyan-300 mb-2">
                Diagrams &amp; Clinical Images ({topicImages.length})
              </p>
              <div className="flex gap-3 overflow-x-auto pb-2 snap-x">
                {topicImages.map(({ page, src }) => (
                  <button key={src} onClick={() => setZoomSrc(src)}
                    className="snap-start shrink-0 w-44 rounded-2xl border border-white/15 bg-white p-1.5 text-left overflow-hidden hover:border-cyan-300 transition-colors">
                    <img src={src} alt={`Diagram from page ${page}`} loading="lazy" className="w-full h-28 object-contain rounded-xl bg-white" />
                    <span className="block text-[10px] font-semibold text-slate-700 mt-1 px-1">Page {page}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {list ? topic.dots.map((d, i) => (
            <button key={d.id} onClick={() => openDot(i)}
              className={`mt-2 w-full whitespace-pre-line rounded-2xl border p-3 text-left text-sm ${read.includes(d.id) ? 'border-emerald-400 bg-emerald-400/10' : 'border-white/10 bg-white/5'}`}>
              {d.key && <span className="text-amber-300">★ </span>}{d.text}
            </button>
          )) : (
            <svg viewBox={`0 0 360 ${Math.ceil(points.length / 4) * 78 + 50}`} className="mt-3 w-full">
              {points.flatMap((p, i) => [i + 1, i + 4, i + (i % 2 ? 3 : 5)].map((j) => {
                const q = points[j];
                if (!q || Math.abs(q.x - p.x) > 130) return null;
                const lit = read.includes(topic.dots[i].id) && read.includes(topic.dots[j].id);
                return <line key={`${i}-${j}`} x1={p.x} y1={p.y} x2={q.x} y2={q.y} stroke={lit ? '#34d399' : '#6d6fd8'} strokeOpacity={lit ? 0.9 : 0.35} strokeWidth={lit ? 2 : 1} className={lit ? 'mm-flow' : undefined} />;
              }))}
              {topic.dots.map((d, i) => {
                const { x, y } = points[i];
                const done = read.includes(d.id);
                const c = done ? '#34d399' : d.key ? '#fbbf24' : '#22d3ee';
                return (
                  <g key={d.id} role="button" tabIndex={0} aria-label={`${d.title}${done ? ', read' : ''}`} onClick={() => openDot(i)}
                    onKeyDown={(e) => e.key === 'Enter' && openDot(i)} className="mm-dot" style={{ animationDelay: `${Math.min(i, 24) * 30}ms` }}>
                    <circle cx={x} cy={y} r={26} fill={c} opacity={0.18} className={at === i ? 'mm-halo' : undefined} />
                    <circle cx={x} cy={y} r={at === i ? 17 : 13} fill={done ? c : '#10122e'} stroke={c} strokeWidth={2.5} />
                    <text x={x} y={y + 4} textAnchor="middle" fontSize={11} fontWeight={700} fill={done ? '#052e1f' : '#fff'}>{done ? '✓' : i + 1}</text>
                    <text x={x} y={y + 30} textAnchor="middle" fontSize={9} fill="#c7d2fe">{d.title.length > 16 ? `${d.title.slice(0, 15)}…` : d.title}</text>
                  </g>
                );
              })}
            </svg>
          )}
        </>
      )}

      {dot && !list && (
        <div className="fixed left-3 right-3 bottom-20 md:bottom-4 md:max-w-xl md:mx-auto z-30 rounded-3xl border border-cyan-300 bg-[#10122e] p-4 shadow-[0_0_40px_-8px_#22d3ee]">
          <p className="text-xs text-violet-300">{dot.group}{dot.key ? ' ★ asked in exams' : ''}{dot.page ? ` · p.${dot.page}` : ''}</p>
          <p className="mt-1 max-h-[26vh] overflow-auto whitespace-pre-line">{dot.text}</p>
          {dotImages.length > 0 && (
            <div className="mt-2 flex gap-2 overflow-x-auto pb-1">
              {dotImages.map((src) => (
                <button key={src} onClick={() => setZoomSrc(src)} className="shrink-0 rounded-xl border border-white/15 bg-white p-1">
                  <img src={src} alt={`Page ${dot.page} diagram`} className="h-20 w-auto object-contain rounded-lg" />
                </button>
              ))}
            </div>
          )}
          <div className="mt-3 flex gap-2">
            <button onClick={() => { save(read.filter((x) => x !== dot.id)); setAt(null); }} className="min-h-[44px] flex-1 rounded-xl border border-white/20">Revise later</button>
            <button onClick={() => (at! + 1 < topic!.dots.length ? openDot(at! + 1) : setAt(null))} className="min-h-[44px] flex-1 rounded-xl bg-emerald-400 text-slate-900 font-bold">
              {at! + 1 < topic!.dots.length ? 'Next' : 'Finish'}
            </button>
          </div>
        </div>
      )}

      {zoomSrc && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4" onClick={() => setZoomSrc(null)}>
          <div className="relative max-w-4xl w-full max-h-[90vh] bg-white rounded-2xl p-2 overflow-auto" onClick={(e) => e.stopPropagation()}>
            <button onClick={() => setZoomSrc(null)} className="absolute top-2 right-2 min-h-[36px] min-w-[36px] rounded-full bg-slate-900 text-white font-bold text-sm">✕</button>
            <img src={zoomSrc} alt="Full diagram preview" className="w-full h-auto object-contain rounded-xl" />
          </div>
        </div>
      )}
    </section>
  );
};
