import React, { useState } from 'react';
import { ArrowRight, Calendar, Camera, Sparkles, Users, X } from 'lucide-react';
import { apiRequest } from '../api.ts';

interface OnboardingModalProps {
  onClose: () => void;
}

const STEPS = [
  {
    icon: Camera,
    title: 'Add Products or Scan Barcodes',
    desc: 'Log groceries, medicines, cosmetics, and household goods across Refrigerator, Freezer, Pantry, or Medicine Cabinet. Scan barcodes to pre-fill names and enter package expiry dates.',
  },
  {
    icon: Calendar,
    title: 'Timezone-Accurate Reminders & Calendar',
    desc: 'Your dashboard and interactive calendar classify items into Safe, Expiring Soon, Expiring Today, and Expired using your exact local timezone.',
  },
  {
    icon: Sparkles,
    title: 'Ask Freshness AI',
    desc: 'Ask "What should I use first?" or "What can I cook using my available vegetables?" Freshness AI reads only your live database inventory and never suggests expired items.',
  },
  {
    icon: Users,
    title: 'Connect Globally with Parent Care',
    desc: 'Generate a secure Family Connect invite code or link so children abroad can monitor their parents’ inventory remotely with Viewer or Manager roles.',
  },
];

export const OnboardingModal: React.FC<OnboardingModalProps> = ({ onClose }) => {
  const [step, setStep] = useState(0);

  const finish = async () => {
    try {
      await apiRequest('/api/settings', {
        method: 'PUT',
        body: JSON.stringify({ onboardingCompleted: true }),
      });
    } catch {
      // ignore
    }
    onClose();
  };

  const current = STEPS[step];
  const Icon = current.icon;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4">
      <div className="w-full max-w-md rounded-2xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 shadow-2xl p-6 space-y-5">
        <div className="flex items-center justify-between">
          <span className="text-xs font-mono text-emerald-700 dark:text-emerald-400">
            Quick Tour · {step + 1} / {STEPS.length}
          </span>
          <button
            type="button"
            onClick={() => void finish()}
            aria-label="Skip onboarding"
            className="rounded-lg p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/30 p-4 inline-flex text-emerald-600 dark:text-emerald-400">
          <Icon className="h-7 w-7" />
        </div>

        <div>
          <h2 className="font-display text-xl font-bold text-slate-900 dark:text-zinc-100">
            {current.title}
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-zinc-300">
            {current.desc}
          </p>
        </div>

        <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-zinc-800">
          <button
            type="button"
            onClick={() => void finish()}
            className="text-xs font-medium text-slate-500 hover:underline cursor-pointer"
          >
            Skip tour
          </button>
          {step < STEPS.length - 1 ? (
            <button
              type="button"
              onClick={() => setStep(step + 1)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 cursor-pointer"
            >
              Next
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void finish()}
              className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 cursor-pointer"
            >
              Start Using Freshness Pocket Keeper
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
