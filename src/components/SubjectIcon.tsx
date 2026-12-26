import React from 'react';
import {
  Activity,
  Baby,
  Bone,
  Brain,
  Bug,
  Ear,
  Eye,
  FlaskConical,
  Globe2,
  HeartHandshake,
  Layers,
  Microscope,
  Pill,
  Scale,
  Scan,
  Scissors,
  ShieldPlus,
  Stethoscope,
  Syringe,
} from 'lucide-react';

interface SubjectIconProps {
  iconKey: string;
  className?: string;
}

export interface SubjectAccentStyle {
  medallion: string;
  softBg: string;
  barGradient: string;
  hoverRing: string;
}

const ACCENT_BY_KEY: Record<string, SubjectAccentStyle> = {
  bone: {
    medallion: 'from-blue-600 to-indigo-700 shadow-sm shadow-blue-900/20',
    softBg: 'bg-blue-50/80 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300',
    barGradient: 'from-blue-600 via-indigo-600 to-cyan-500',
    hoverRing: 'hover:border-blue-400/70 dark:hover:border-blue-500/60',
  },
  activity: {
    medallion: 'from-emerald-500 to-teal-700 shadow-sm shadow-emerald-900/20',
    softBg: 'bg-emerald-50/80 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300',
    barGradient: 'from-emerald-500 via-teal-500 to-cyan-500',
    hoverRing: 'hover:border-emerald-400/70 dark:hover:border-emerald-500/60',
  },
  flask: {
    medallion: 'from-amber-500 to-orange-600 shadow-sm shadow-amber-900/20',
    softBg: 'bg-amber-50/80 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300',
    barGradient: 'from-amber-500 via-orange-500 to-yellow-500',
    hoverRing: 'hover:border-amber-400/70 dark:hover:border-amber-500/60',
  },
  microscope: {
    medallion: 'from-rose-500 to-red-700 shadow-sm shadow-rose-900/20',
    softBg: 'bg-rose-50/80 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300',
    barGradient: 'from-rose-500 via-pink-600 to-red-600',
    hoverRing: 'hover:border-rose-400/70 dark:hover:border-rose-500/60',
  },
  pill: {
    medallion: 'from-violet-600 to-purple-700 shadow-sm shadow-violet-900/20',
    softBg: 'bg-violet-50/80 dark:bg-violet-950/40 text-violet-700 dark:text-violet-300',
    barGradient: 'from-violet-600 via-purple-600 to-fuchsia-500',
    hoverRing: 'hover:border-violet-400/70 dark:hover:border-violet-500/60',
  },
  bug: {
    medallion: 'from-lime-600 to-emerald-700 shadow-sm shadow-lime-900/20',
    softBg: 'bg-lime-50/80 dark:bg-lime-950/40 text-lime-700 dark:text-lime-300',
    barGradient: 'from-lime-500 via-green-600 to-emerald-600',
    hoverRing: 'hover:border-lime-400/70 dark:hover:border-lime-500/60',
  },
  scale: {
    medallion: 'from-slate-600 to-zinc-800 shadow-sm shadow-slate-900/20',
    softBg: 'bg-slate-100 dark:bg-slate-800/60 text-slate-700 dark:text-slate-300',
    barGradient: 'from-slate-600 via-zinc-600 to-stone-700',
    hoverRing: 'hover:border-slate-400/70 dark:hover:border-slate-500/60',
  },
  globe: {
    medallion: 'from-sky-500 to-blue-700 shadow-sm shadow-sky-900/20',
    softBg: 'bg-sky-50/80 dark:bg-sky-950/40 text-sky-700 dark:text-sky-300',
    barGradient: 'from-sky-500 via-cyan-600 to-blue-600',
    hoverRing: 'hover:border-sky-400/70 dark:hover:border-sky-500/60',
  },
  eye: {
    medallion: 'from-cyan-500 to-sky-700 shadow-sm shadow-cyan-900/20',
    softBg: 'bg-cyan-50/80 dark:bg-cyan-950/40 text-cyan-700 dark:text-cyan-300',
    barGradient: 'from-cyan-500 via-sky-500 to-blue-600',
    hoverRing: 'hover:border-cyan-400/70 dark:hover:border-cyan-500/60',
  },
  ear: {
    medallion: 'from-orange-500 to-rose-600 shadow-sm shadow-orange-900/20',
    softBg: 'bg-orange-50/80 dark:bg-orange-950/40 text-orange-700 dark:text-orange-300',
    barGradient: 'from-orange-500 via-amber-500 to-rose-500',
    hoverRing: 'hover:border-orange-400/70 dark:hover:border-orange-500/60',
  },
  stethoscope: {
    medallion: 'from-indigo-600 to-blue-800 shadow-sm shadow-indigo-900/20',
    softBg: 'bg-indigo-50/80 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300',
    barGradient: 'from-indigo-600 via-blue-600 to-sky-500',
    hoverRing: 'hover:border-indigo-400/70 dark:hover:border-indigo-500/60',
  },
  scissors: {
    medallion: 'from-teal-600 to-cyan-800 shadow-sm shadow-teal-900/20',
    softBg: 'bg-teal-50/80 dark:bg-teal-950/40 text-teal-700 dark:text-teal-300',
    barGradient: 'from-teal-500 via-cyan-600 to-sky-600',
    hoverRing: 'hover:border-teal-400/70 dark:hover:border-teal-500/60',
  },
  'heart-handshake': {
    medallion: 'from-pink-500 to-rose-700 shadow-sm shadow-pink-900/20',
    softBg: 'bg-pink-50/80 dark:bg-pink-950/40 text-pink-700 dark:text-pink-300',
    barGradient: 'from-pink-500 via-rose-500 to-red-500',
    hoverRing: 'hover:border-pink-400/70 dark:hover:border-pink-500/60',
  },
  baby: {
    medallion: 'from-fuchsia-500 to-purple-700 shadow-sm shadow-fuchsia-900/20',
    softBg: 'bg-fuchsia-50/80 dark:bg-fuchsia-950/40 text-fuchsia-700 dark:text-fuchsia-300',
    barGradient: 'from-fuchsia-500 via-pink-500 to-purple-600',
    hoverRing: 'hover:border-fuchsia-400/70 dark:hover:border-fuchsia-500/60',
  },
  'shield-plus': {
    medallion: 'from-stone-600 to-slate-800 shadow-sm shadow-stone-900/20',
    softBg: 'bg-stone-100 dark:bg-stone-800/60 text-stone-700 dark:text-stone-300',
    barGradient: 'from-stone-600 via-slate-600 to-blue-700',
    hoverRing: 'hover:border-stone-400/70 dark:hover:border-stone-500/60',
  },
  layers: {
    medallion: 'from-amber-600 to-red-600 shadow-sm shadow-amber-900/20',
    softBg: 'bg-amber-50/80 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300',
    barGradient: 'from-amber-500 via-orange-600 to-red-500',
    hoverRing: 'hover:border-amber-400/70 dark:hover:border-amber-500/60',
  },
  brain: {
    medallion: 'from-purple-600 to-indigo-700 shadow-sm shadow-purple-900/20',
    softBg: 'bg-purple-50/80 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300',
    barGradient: 'from-purple-500 via-violet-600 to-indigo-600',
    hoverRing: 'hover:border-purple-400/70 dark:hover:border-purple-500/60',
  },
  scan: {
    medallion: 'from-cyan-600 to-slate-800 shadow-sm shadow-cyan-900/20',
    softBg: 'bg-cyan-50/80 dark:bg-cyan-950/40 text-cyan-700 dark:text-cyan-300',
    barGradient: 'from-cyan-500 via-blue-600 to-slate-700',
    hoverRing: 'hover:border-cyan-400/70 dark:hover:border-cyan-500/60',
  },
  syringe: {
    medallion: 'from-emerald-600 to-cyan-700 shadow-sm shadow-emerald-900/20',
    softBg: 'bg-emerald-50/80 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300',
    barGradient: 'from-emerald-500 via-teal-500 to-sky-600',
    hoverRing: 'hover:border-emerald-400/70 dark:hover:border-emerald-500/60',
  },
};

export function getSubjectAccentStyle(iconKey: string, phase?: string): SubjectAccentStyle {
  if (ACCENT_BY_KEY[iconKey]) return ACCENT_BY_KEY[iconKey];
  if (phase === 'Pre-Clinical') return ACCENT_BY_KEY.bone;
  if (phase === 'Para-Clinical') return ACCENT_BY_KEY.pill;
  return ACCENT_BY_KEY.stethoscope;
}

export const SubjectIcon: React.FC<SubjectIconProps> = ({
  iconKey,
  className = 'w-5 h-5',
}) => {
  switch (iconKey) {
    case 'bone':
      return <Bone className={className} />;
    case 'activity':
      return <Activity className={className} />;
    case 'flask':
      return <FlaskConical className={className} />;
    case 'microscope':
      return <Microscope className={className} />;
    case 'pill':
      return <Pill className={className} />;
    case 'bug':
      return <Bug className={className} />;
    case 'scale':
      return <Scale className={className} />;
    case 'globe':
      return <Globe2 className={className} />;
    case 'eye':
      return <Eye className={className} />;
    case 'ear':
      return <Ear className={className} />;
    case 'stethoscope':
      return <Stethoscope className={className} />;
    case 'scissors':
      return <Scissors className={className} />;
    case 'heart-handshake':
      return <HeartHandshake className={className} />;
    case 'baby':
      return <Baby className={className} />;
    case 'shield-plus':
      return <ShieldPlus className={className} />;
    case 'layers':
      return <Layers className={className} />;
    case 'brain':
      return <Brain className={className} />;
    case 'scan':
      return <Scan className={className} />;
    case 'syringe':
      return <Syringe className={className} />;
    default:
      return <Stethoscope className={className} />;
  }
};
