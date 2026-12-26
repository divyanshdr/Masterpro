import React from 'react';
import {
  ArrowRight,
  Award,
  BookOpen,
  BrainCircuit,
  ClipboardCheck,
  HardDriveDownload,
  Sparkles,
} from 'lucide-react';

interface WelcomeSplashViewProps {
  totalQuestions: number;
  subjectCount: number;
  onEnterWorkspace: () => void;
  onStartMockTest: () => void;
}

const HIGHLIGHTS = [
  {
    icon: ClipboardCheck,
    accent: 'from-blue-600 to-indigo-600',
    title: '150-MCQ High-Yield Mock Exam',
    detail: 'Balanced full-length FMGE paper spanning all 19 MBBS subjects.',
  },
  {
    icon: BrainCircuit,
    accent: 'from-rose-500 to-pink-600',
    title: 'Smart Mistake Recall Memory',
    detail: 'Tracks missed questions and resurfaces them randomly even after re-work.',
  },
  {
    icon: Sparkles,
    accent: 'from-amber-500 to-orange-600',
    title: '50:50 & Option Elimination',
    detail: 'Rule out distractors, write pearls, and switch Tutor or Exam modes anytime.',
  },
  {
    icon: HardDriveDownload,
    accent: 'from-emerald-500 to-teal-600',
    title: 'Automatic & Exportable Offline',
    detail: 'Auto-cached in local storage plus full JSON & image ZIP downloads.',
  },
];

export const WelcomeSplashView: React.FC<WelcomeSplashViewProps> = ({
  totalQuestions,
  subjectCount,
  onEnterWorkspace,
  onStartMockTest,
}) => {
  return (
    <div className="relative min-h-screen flex flex-col items-center justify-center px-4 py-10 sm:px-6 bg-[#EEF3FC] dark:bg-[#0B0F17] text-stone-900 dark:text-stone-100 overflow-hidden">
      {/* Luminous Ambient Gradient Mesh for Frosted Glass Depth */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -top-32 -left-24 w-[520px] h-[520px] rounded-full bg-blue-500/22 dark:bg-blue-700/18 blur-3xl animate-float-slow" />
        <div className="absolute top-1/3 right-[-120px] w-[420px] h-[420px] rounded-full bg-cyan-400/20 dark:bg-cyan-700/14 blur-3xl animate-float-slow" />
        <div className="absolute -bottom-24 left-1/4 w-[460px] h-[460px] rounded-full bg-teal-400/18 dark:bg-teal-700/15 blur-3xl animate-float-slow" />
      </div>

      <div className="relative z-10 max-w-3xl w-full space-y-8 text-center">
        {/* Clean Minimalistic Squircle Emblem with Self-Drawing ECG Trace */}
        <div className="flex flex-col items-center gap-4 animate-splash-shield">
          <div className="relative w-20 h-20 sm:w-24 sm:h-24 flex items-center justify-center animate-float-slow">
            <svg
              viewBox="0 0 80 80"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              className="w-full h-full drop-shadow-[0_14px_28px_rgba(29,78,216,0.28)]"
              aria-hidden="true"
            >
              <defs>
                <linearGradient id="welcomeMinimalGrad" x1="8" y1="4" x2="72" y2="76" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#1D4ED8" />
                  <stop offset="55%" stopColor="#0284C7" />
                  <stop offset="100%" stopColor="#0D9488" />
                </linearGradient>
              </defs>

              <rect
                x="4"
                y="4"
                width="72"
                height="72"
                rx="22"
                fill="url(#welcomeMinimalGrad)"
              />
              <rect
                x="5.5"
                y="5.5"
                width="69"
                height="69"
                rx="20.5"
                stroke="rgba(255,255,255,0.28)"
                strokeWidth="1.6"
              />
              <path
                d="M17 42H27.2L33.6 25L42.2 55.6L50.4 29.6L55.6 42H63"
                stroke="#FFFFFF"
                strokeWidth="4.4"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="animate-ecg-draw"
              />
            </svg>
          </div>

          <div className="space-y-2">
            <p className="text-xs sm:text-sm font-semibold text-[#1D4ED8] dark:text-sky-400">
              FMGE Master · {subjectCount || 19} MBBS Subjects ·{' '}
              <span className="font-mono tabular-nums">{totalQuestions || 1128}+</span> High-Yield MCQs
            </p>
            <h1 className="font-display text-3xl sm:text-5xl font-extrabold tracking-tight text-stone-900 dark:text-white text-balance">
              Master Every Clinical Concept Before Exam Day
            </h1>
            <p className="text-sm sm:text-base text-stone-600 dark:text-stone-400 max-w-xl mx-auto">
              Structured FMGE question banks, smart mistake recall, clinical image spotters, and full-length mock testing built for serious recall.
            </p>
          </div>
        </div>

        {/* Frosted Glass Capability Highlights */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-left">
          {HIGHLIGHTS.map((item, idx) => {
            const Icon = item.icon;
            return (
              <div
                key={item.title}
                style={{ animationDelay: `${160 + idx * 80}ms` }}
                className="glass-panel rounded-2xl p-4 flex items-start gap-3.5 animate-splash-rise"
              >
                <div
                  className={`w-10 h-10 rounded-xl bg-gradient-to-br ${item.accent} text-white flex items-center justify-center shrink-0 shadow-sm`}
                >
                  <Icon className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h2 className="font-display text-sm font-bold text-stone-900 dark:text-white">
                    {item.title}
                  </h2>
                  <p className="mt-0.5 text-xs text-stone-600 dark:text-stone-400 leading-relaxed">
                    {item.detail}
                  </p>
                </div>
              </div>
            );
          })}
        </div>

        {/* Immediate Actions */}
        <div
          style={{ animationDelay: '480ms' }}
          className="flex flex-col sm:flex-row items-center justify-center gap-3 animate-splash-rise"
        >
          <button
            type="button"
            onClick={onEnterWorkspace}
            className="w-full sm:w-auto min-h-[48px] px-7 py-3 rounded-xl bg-gradient-to-r from-[#1E3A8A] via-[#1D4ED8] to-[#0284C7] hover:brightness-110 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 shadow-lg shadow-blue-900/20 transition-all active:scale-[0.98] whitespace-nowrap"
          >
            <BookOpen className="w-4 h-4" />
            <span>Enter Workspace</span>
            <ArrowRight className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={onStartMockTest}
            className="w-full sm:w-auto min-h-[48px] px-6 py-3 rounded-xl glass-card hover:border-blue-500/70 text-stone-900 dark:text-stone-100 text-sm font-semibold inline-flex items-center justify-center gap-2 transition-all active:scale-[0.98] whitespace-nowrap"
          >
            <Award className="w-4 h-4 text-[#1D4ED8] dark:text-sky-400" />
            <span>Start 150-MCQ Mock Test 1</span>
          </button>
        </div>
      </div>
    </div>
  );
};
