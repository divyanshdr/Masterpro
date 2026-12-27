import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, Bookmark, Check, ChevronLeft, ChevronRight, Eye, EyeOff, Play, Search, Star, X } from 'lucide-react';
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

const KEY = 'mindmap-read';

// Add new subjects here once their data exists.
const CHAPTERS = chapters(biochemistry, 'bio');
const TOPICS = CHAPTERS.flatMap((c, ci) => c.topics.map((t) => ({ ...t, ci })));
const DOTS = TOPICS.flatMap((t) => t.dots.map((d) => ({ ...d, topicId: t.id, topicName: t.name })));

const stored = <T,>(key: string, fallback: T): T => {
  try { return JSON.parse(localStorage.getItem(key) ?? '') as T; } catch { return fallback; }
};
function useStored<T>(key: string, fallback: T) {
  const [value, setValue] = useState<T>(() => stored(key, fallback));
  useEffect(() => {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* blocked */ }
  }, [key, value]);
  return [value, setValue] as const;
}

const picsFor = (pages: (number | undefined)[]) =>
  Array.from(new Set(pages.filter((p): p is number => p !== undefined)))
    .sort((a, b) => a - b)
    .flatMap((page) => ((biochemistryImagesByPage as Record<number, string[]>)[page] ?? [])
      .map((src) => ({ page, src: `${import.meta.env.BASE_URL}${src}` })));
type Pic = ReturnType<typeof picsFor>[number];

const COLORS = ['#2563eb', '#7c3aed', '#0891b2', '#db2777', '#d97706', '#059669', '#4f46e5'];
type Node = { id: string; label: string; color: string; parent?: string; kind: 'hub' | 'dot' | 'pic'; done?: boolean; star?: boolean; note?: string; src?: string; onTap: () => void };

// Dots laid out in a snake grid that always fits the box; extra dots go to more pages.
const Network: React.FC<{ nodes: Node[]; page: number; setPage: (n: number) => void; active?: string }> = ({ nodes, page, setPage, active }) => {
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const swipe = useRef(0);
  useLayoutEffect(() => {
    const el = box.current!;
    const measure = () => setSize({ w: el.clientWidth, h: el.clientHeight });
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const cols = Math.max(2, Math.floor(size.w / 92));
  const rows = Math.max(2, Math.floor(size.h / 80));
  const per = cols * rows;
  const pages = Math.max(1, Math.ceil(nodes.length / per));
  const current = Math.min(page, pages - 1);
  const shown = size.w ? nodes.slice(current * per, (current + 1) * per) : [];
  // Spread a sparse map over the whole box.
  const usedRows = Math.max(1, Math.ceil(shown.length / cols));
  const cw = size.w / cols;
  const ch = Math.min(size.h / usedRows, 130);
  const at = shown.map((_, i) => {
    const r = Math.floor(i / cols);
    const c = r % 2 ? cols - 1 - (i % cols) : i % cols;
    return { x: cw * (c + 0.5) + ((i * 7) % 9) - 4, y: (size.h - ch * usedRows) / 2 + ch * r + 20 + ((i * 13) % 11) };
  });
  const turn = (step: number) => setPage(Math.max(0, Math.min(pages - 1, current + step)));
  return (
    <>
      <div ref={box} className="relative flex-1 min-h-0 overflow-hidden"
        onTouchStart={(e) => { swipe.current = e.touches[0].clientX; }}
        onTouchEnd={(e) => { const dx = e.changedTouches[0].clientX - swipe.current; if (Math.abs(dx) > 60) turn(dx < 0 ? 1 : -1); }}>
        <svg className="absolute inset-0 w-full h-full" aria-hidden="true">
          {shown.map((n, i) => {
            const found = shown.findIndex((m) => m.id === n.parent);
            const j = found >= 0 ? found : i - 1;
            return j < 0 ? null : <line key={n.id} x1={at[j].x} y1={at[j].y} x2={at[i].x} y2={at[i].y} stroke={n.color} strokeOpacity={0.35} strokeWidth={1.5} />;
          })}
        </svg>
        {shown.map((n, i) => (
          <button key={n.id} type="button" onClick={n.onTap} aria-label={`${n.label}${n.done ? ', read' : ''}`}
            className="mm-float absolute flex flex-col items-center"
            style={{ left: at[i].x - cw / 2, top: at[i].y - 16, width: cw, animationDelay: `${-(i % 7) * 0.6}s` }}>
            <span className={`relative inline-flex items-center justify-center overflow-hidden border-[3px] shadow-md ${n.kind === 'hub' ? 'w-9 h-9 rounded-xl' : 'w-8 h-8 rounded-full'} ${active === n.id ? 'ring-4 ring-sky-400/60' : ''}`}
              style={{ borderColor: n.done ? '#10b981' : n.color, background: n.done ? '#10b981' : n.kind === 'hub' ? n.color : 'var(--mm-fill)' }}>
              {n.src ? <img src={n.src} alt="" className="w-full h-full object-cover bg-white" />
                : n.done ? <Check className="w-4 h-4 text-white" strokeWidth={3} />
                : n.star ? <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-500" />
                : n.note ? <span className={`text-[10px] font-bold ${n.kind === 'hub' ? 'text-white' : 'text-slate-700 dark:text-slate-200'}`}>{n.note}</span> : null}
            </span>
            <span className="mt-0.5 px-0.5 line-clamp-2 text-center text-[10.5px] leading-[1.15] font-semibold text-slate-700 dark:text-slate-200 break-words">{n.label}</span>
          </button>
        ))}
        {!nodes.length && <p className="p-6 text-center text-sm text-slate-500">Nothing here yet.</p>}
      </div>
      {pages > 1 && (
        <div className="flex items-center justify-center gap-3 text-xs font-semibold text-slate-500">
          <button type="button" onClick={() => turn(-1)} disabled={!current} aria-label="Previous page" className="w-11 h-9 inline-flex items-center justify-center disabled:opacity-30"><ChevronLeft className="w-5 h-5" /></button>
          <span>{current + 1} / {pages} · swipe</span>
          <button type="button" onClick={() => turn(1)} disabled={current === pages - 1} aria-label="Next page" className="w-11 h-9 inline-flex items-center justify-center disabled:opacity-30"><ChevronRight className="w-5 h-5" /></button>
        </div>
      )}
    </>
  );
};

const Viewer: React.FC<{ pics: Pic[]; start: number; onClose: () => void }> = ({ pics, start, onClose }) => {
  const [i, setI] = useState(start);
  const [zoomed, setZoomed] = useState(false);
  const go = (step: number) => { setZoomed(false); setI((n) => (n + step + pics.length) % pics.length); };
  const btn = 'w-11 h-11 inline-flex items-center justify-center rounded-full bg-white/15 text-white';
  return createPortal(
    <div role="dialog" aria-modal="true" aria-label="Diagram viewer" className="fixed inset-0 z-[100] flex flex-col bg-slate-950/95 pt-safe pb-safe">
      <div className="flex items-center justify-between px-3 py-2 text-sm text-white">
        <span>Page {pics[i].page} · {i + 1} of {pics.length}</span>
        <button type="button" onClick={onClose} aria-label="Close" className={btn}><X className="w-5 h-5" /></button>
      </div>
      <div className="flex-1 min-h-0 overflow-auto flex p-2">
        <img src={pics[i].src} alt={`Diagram from page ${pics[i].page}`} onClick={() => setZoomed(!zoomed)}
          className={`m-auto rounded-lg bg-white ${zoomed ? 'w-[250%] max-w-none' : 'max-w-full max-h-full object-contain'}`} />
      </div>
      {pics.length > 1 && (
        <div className="flex justify-center gap-6 py-2">
          <button type="button" onClick={() => go(-1)} aria-label="Previous diagram" className={btn}><ChevronLeft className="w-5 h-5" /></button>
          <button type="button" onClick={() => go(1)} aria-label="Next diagram" className={btn}><ChevronRight className="w-5 h-5" /></button>
        </div>
      )}
    </div>,
    document.body,
  );
};

type View = { type: 'home' } | { type: 'chapter'; ci: number } | { type: 'topic'; id: string } | { type: 'revise' };

export const MindMapsView: React.FC = () => {
  const [view, setView] = useState<View>({ type: 'home' });
  const [page, setPage] = useState(0);
  const [open, setOpen] = useState<string | null>(null);
  const [revealed, setRevealed] = useState(false);
  const [closed, setClosed] = useState<string[]>([]);
  const [query, setQuery] = useState<string | null>(null);
  const [viewer, setViewer] = useState<{ pics: Pic[]; start: number } | null>(null);
  const [read, setRead] = useStored<string[]>(KEY, []);
  const [revise, setRevise] = useStored<string[]>('mindmap-revise', []);
  const [answers, setAnswers] = useStored('mindmap-answers', true);
  const [starOnly, setStarOnly] = useStored('mindmap-star', false);
  const [last, setLast] = useStored<string>('mindmap-last', '');

  // Fill exactly the space between the app header and the bottom navigation.
  const root = useRef<HTMLElement>(null);
  const [height, setHeight] = useState(520);
  useLayoutEffect(() => {
    window.scrollTo(0, 0);
    const fit = () => {
      const top = root.current!.getBoundingClientRect().top + window.scrollY;
      const nav = window.innerWidth < 768 ? 72 : 24;
      setHeight(Math.max(320, window.innerHeight - top - nav));
      const main = root.current!.closest('main');
      if (main) root.current!.style.marginBottom = `${nav - parseFloat(getComputedStyle(main).paddingBottom)}px`;
    };
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, []);

  const go = (next: View, dotId: string | null = null) => {
    setView(next);
    setPage(0);
    setOpen(dotId);
    setRevealed(false);
    setClosed([]);
    setQuery(null);
    if (next.type === 'topic') setLast(next.id);
  };
  const keep = (d: Dot) => !starOnly || d.key;
  const done = (dots: Dot[]) => dots.length > 0 && dots.every((d) => read.includes(d.id));
  const markRead = (ids: string[]) => setRead(Array.from(new Set([...read, ...ids])));

  const topic = view.type === 'topic' ? TOPICS.find((t) => t.id === view.id)! : null;
  const list = (topic ? topic.dots : view.type === 'revise' ? DOTS.filter((d) => revise.includes(d.id)) : []).filter(keep);
  const current = list.find((d) => d.id === open) ?? DOTS.find((d) => d.id === open);
  const index = current ? list.findIndex((d) => d.id === current.id) : -1;
  const show = (d: Dot) => {
    setOpen(d.id);
    setRevealed(false);
    if (answers || !d.title.trim().endsWith('?')) markRead([d.id]);
  };
  const label = (d: Dot) => (d.title.trim().length > 2 ? d.title : d.text.split('\n')[1] ?? d.text);

  const nodes: Node[] = [];
  if (view.type === 'home') {
    CHAPTERS.forEach((c, ci) => {
      const dots = c.topics.flatMap((t) => t.dots).filter(keep);
      if (dots.length) nodes.push({ id: c.name, label: c.name, color: COLORS[ci % 7], kind: 'hub', done: done(dots), note: String(dots.filter((d) => read.includes(d.id)).length || ''), onTap: () => go({ type: 'chapter', ci }) });
    });
  } else if (view.type === 'chapter') {
    CHAPTERS[view.ci].topics.forEach((t) => {
      const dots = t.dots.filter(keep);
      if (dots.length) nodes.push({ id: t.id, label: t.name, color: COLORS[view.ci % 7], kind: 'dot', done: done(dots), note: String(dots.length), onTap: () => go({ type: 'topic', id: t.id }) });
    });
  } else {
    const groups = Array.from(new Set(list.map((d) => d.group)));
    const pics = picsFor(list.map((d) => d.page));
    groups.forEach((g, gi) => {
      const color = COLORS[gi % 7];
      const mine = list.filter((d) => d.group === g);
      const hub = groups.length > 1 ? `hub:${g}` : undefined;
      const hidden = hub && closed.includes(hub);
      if (hub) nodes.push({ id: hub, label: g, color, kind: 'hub', note: hidden ? `+${mine.length}` : '−', onTap: () => setClosed(hidden ? closed.filter((x) => x !== hub) : [...closed, hub]) });
      if (hidden) return;
      mine.forEach((d) => nodes.push({ id: d.id, label: label(d), color, parent: hub, kind: 'dot', done: read.includes(d.id), star: d.key, onTap: () => show(d) }));
      picsFor(mine.map((d) => d.page)).forEach((p) => {
        if (nodes.some((n) => n.src === p.src)) return;
        nodes.push({ id: p.src, label: `Diagram p.${p.page}`, color, parent: hub, kind: 'pic', src: p.src, onTap: () => setViewer({ pics, start: pics.findIndex((x) => x.src === p.src) }) });
      });
    });
  }

  const at = topic ? TOPICS.findIndex((t) => t.id === topic.id) : -1;
  const nextTopic = at >= 0 ? TOPICS.slice(at + 1).find((t) => t.dots.some(keep)) : undefined;
  const title = topic?.name ?? (view.type === 'chapter' ? CHAPTERS[view.ci].name : view.type === 'revise' ? 'Revise later' : 'Biochemistry');
  const lastTopic = TOPICS.find((t) => t.id === last);
  const found = query && query.trim().length > 1
    ? DOTS.filter((d) => `${d.topicName} ${d.title} ${d.text}`.toLowerCase().includes(query.trim().toLowerCase())).slice(0, 30)
    : [];
  const chip = (on: boolean) => `min-w-[40px] h-10 px-2 inline-flex items-center justify-center gap-1 rounded-xl text-xs font-semibold ${on ? 'bg-[#1D4ED8] text-white' : 'glass-inset text-slate-600 dark:text-slate-300'}`;
  const action = 'min-h-[44px] flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl text-sm font-semibold';
  const primary = `${action} bg-gradient-to-r from-[#1E3A8A] to-[#1D4ED8] text-white`;
  const hidden = current && !answers && !revealed && current.title.trim().endsWith('?');

  return (
    <section ref={root} style={{ height }} className="relative max-w-3xl mx-auto flex flex-col gap-2 [--mm-fill:#fff] dark:[--mm-fill:#161B22]">
      <style>{`.mm-float{animation:mmf 5s ease-in-out infinite}@keyframes mmf{50%{transform:translateY(-4px)}}@media (prefers-reduced-motion:reduce){.mm-float{animation:none}}`}</style>
      <div className="flex items-center gap-1.5">
        {view.type !== 'home' && (
          <button type="button" aria-label="Back" className={chip(false)}
            onClick={() => go(topic ? { type: 'chapter', ci: topic.ci } : { type: 'home' })}><ArrowLeft className="w-4 h-4" /></button>
        )}
        <h1 className="flex-1 min-w-0 truncate font-display text-base font-bold text-stone-900 dark:text-white">{title}</h1>
        <button type="button" aria-label="Search" onClick={() => setQuery('')} className={chip(false)}><Search className="w-4 h-4" /></button>
        <button type="button" aria-label="Exam questions only" aria-pressed={starOnly} onClick={() => { setStarOnly(!starOnly); setPage(0); setOpen(null); }} className={chip(starOnly)}><Star className="w-4 h-4" /></button>
        <button type="button" aria-label="Show answers" aria-pressed={answers} onClick={() => setAnswers(!answers)} className={chip(answers)}>{answers ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}</button>
        <button type="button" aria-label={`Revise later, ${revise.length} points`} onClick={() => go({ type: 'revise' })} className={chip(view.type === 'revise')}><Bookmark className="w-4 h-4" />{revise.length || ''}</button>
      </div>

      <div className="glass-card rounded-2xl flex-1 min-h-0 flex flex-col p-1">
        <Network key={JSON.stringify(view)} nodes={nodes} page={page} setPage={setPage} active={open ?? undefined} />
      </div>

      {view.type === 'home' && lastTopic && (
        <button type="button" onClick={() => go({ type: 'topic', id: lastTopic.id })} className={`${primary} flex-none`}><Play className="w-4 h-4 fill-current" /> <span className="truncate">Continue: {lastTopic.name}</span></button>
      )}
      {topic && (
        <button type="button" className={`${primary} flex-none`}
          onClick={() => { markRead(list.map((d) => d.id)); go(nextTopic ? { type: 'topic', id: nextTopic.id } : { type: 'home' }); }}>
          <span className="truncate">{nextTopic ? `Done · Next: ${nextTopic.name}` : 'Done'}</span><ChevronRight className="w-4 h-4 shrink-0" />
        </button>
      )}

      {current && (
        <div className="absolute inset-x-0 bottom-0 z-20 max-h-[75%] flex flex-col rounded-2xl border border-blue-300 dark:border-blue-800 bg-white dark:bg-[#161B22] p-3 shadow-2xl">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
            <span className="flex-1 truncate">{current.group}{current.page ? ` · p.${current.page}` : ''}{current.key ? ' · asked in exams' : ''}</span>
            <button type="button" aria-label="Close" onClick={() => setOpen(null)} className="w-9 h-9 inline-flex items-center justify-center"><X className="w-4 h-4" /></button>
          </div>
          <div className="min-h-0 overflow-auto text-sm leading-relaxed text-stone-800 dark:text-stone-100 break-words">
            {current.title.trim().endsWith('?') && <p className="font-semibold">{current.title}</p>}
            {hidden ? (
              <button type="button" onClick={() => { setRevealed(true); markRead([current.id]); }} className="min-h-[44px] font-semibold text-[#1D4ED8] dark:text-sky-400">Show answer</button>
            ) : <p className="whitespace-pre-line">{current.text}</p>}
            <div className="mt-2 flex gap-2">
              {!hidden && picsFor([current.page]).map((p, i, all) => (
                <button key={p.src} type="button" onClick={() => setViewer({ pics: all, start: i })} className="min-w-0 flex-1 max-w-[140px] rounded-lg border border-slate-200 bg-white p-1">
                  <img src={p.src} alt={`Diagram from page ${p.page}`} className="w-full h-20 object-contain" />
                </button>
              ))}
            </div>
          </div>
          <div className="mt-2 flex gap-2">
            {index > 0 && <button type="button" aria-label="Previous point" onClick={() => show(list[index - 1])} className={`${action} glass-inset !flex-none w-11`}><ChevronLeft className="w-4 h-4" /></button>}
            <button type="button" aria-pressed={revise.includes(current.id)} className={`${action} glass-inset`}
              onClick={() => setRevise(revise.includes(current.id) ? revise.filter((x) => x !== current.id) : [...revise, current.id])}>
              <Bookmark className={`w-4 h-4 ${revise.includes(current.id) ? 'fill-current' : ''}`} /> {revise.includes(current.id) ? 'Saved' : 'Revise later'}
            </button>
            {index >= 0 && index < list.length - 1 && <button type="button" onClick={() => show(list[index + 1])} className={primary}>Next <ChevronRight className="w-4 h-4" /></button>}
          </div>
        </div>
      )}

      {query !== null && (
        <div className="absolute inset-0 z-30 flex flex-col gap-2 rounded-2xl bg-[#EEF3FC] dark:bg-[#0B0F17]">
          <div className="flex gap-2">
            <input autoFocus value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search: Pompe, PFK-1…" aria-label="Search all topics"
              className="flex-1 min-w-0 min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#161B22] px-3 text-base text-stone-900 dark:text-white" />
            <button type="button" aria-label="Close search" onClick={() => setQuery(null)} className={chip(false)}><X className="w-4 h-4" /></button>
          </div>
          <div className="min-h-0 overflow-auto space-y-1.5">
            {found.map((d) => (
              <button key={d.id} type="button" onClick={() => { setStarOnly(false); go({ type: 'topic', id: d.topicId }, d.id); }} className="glass-card w-full rounded-xl p-2.5 text-left">
                <span className="block text-[11px] font-semibold text-slate-500">{d.topicName}</span>
                <span className="line-clamp-2 text-sm text-stone-800 dark:text-stone-100">{d.title.endsWith('?') ? d.title : d.text}</span>
              </button>
            ))}
            {query.trim().length > 1 && !found.length && <p className="p-4 text-center text-sm text-slate-500">No matches.</p>}
          </div>
        </div>
      )}

      {viewer && <Viewer {...viewer} onClose={() => setViewer(null)} />}
    </section>
  );
};
