import React from 'react';
import { Leaf } from 'lucide-react';

export const BrandMark: React.FC<{ size?: 'sm' | 'md' }> = ({ size = 'md' }) => {
  return (
    <span className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0">
      <span
        className={`inline-flex items-center justify-center rounded-xl bg-emerald-600 text-white ${
          size === 'sm' ? 'h-8 w-8' : 'h-9 w-9'
        }`}
      >
        <Leaf className={size === 'sm' ? 'h-4 w-4' : 'h-5 w-5'} aria-hidden="true" />
      </span>
      <span
        className={`font-display font-bold tracking-tight text-slate-900 dark:text-zinc-100 ${
          size === 'sm' ? 'text-base' : 'text-lg'
        }`}
      >
        Freshness Pocket Keeper
      </span>
    </span>
  );
};

export const ProductImage: React.FC<{
  src: string | null | undefined;
  alt: string;
  className?: string;
  fallbackLabel?: string;
}> = ({ src, alt, className = '', fallbackLabel }) => {
  const [failed, setFailed] = React.useState(false);

  if (!src || failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-emerald-50 via-slate-50 to-teal-50 dark:from-zinc-900 dark:via-zinc-900 dark:to-emerald-950/30 text-emerald-700 dark:text-emerald-400 p-4 text-center ${className}`}
      >
        <Leaf className="h-7 w-7 mb-1.5 opacity-75" aria-hidden="true" />
        <span className="text-xs font-medium text-slate-600 dark:text-zinc-400 line-clamp-2">
          {fallbackLabel || alt}
        </span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
};
