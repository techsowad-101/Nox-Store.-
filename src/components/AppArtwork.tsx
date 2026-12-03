import React, { useState } from 'react';
import { Package } from 'lucide-react';

interface AppIconProps {
  src?: string;
  name: string;
  sizeClass?: string;
  roundedClass?: string;
}

export function AppIcon({
  src,
  name,
  sizeClass = 'w-14 h-14',
  roundedClass = 'rounded-2xl',
}: AppIconProps) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    const initials = name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() || '')
      .join('');

    return (
      <div
        aria-label={name}
        className={`${sizeClass} ${roundedClass} shrink-0 flex items-center justify-center bg-gradient-to-br from-zinc-900 to-violet-950 dark:from-zinc-800 dark:to-violet-950 text-violet-200 border border-zinc-200 dark:border-zinc-800 font-display font-semibold select-none`}
      >
        {initials || <Package className="w-5 h-5" />}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={`${name} icon`}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`${sizeClass} ${roundedClass} shrink-0 object-cover border border-zinc-200 dark:border-zinc-800 bg-zinc-100 dark:bg-zinc-900`}
    />
  );
}

interface MediaFrameProps {
  src?: string;
  alt: string;
  className?: string;
}

export function MediaFrame({ src, alt, className = '' }: MediaFrameProps) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={`${className} flex items-center justify-center bg-gradient-to-br from-zinc-900 via-[#14121E] to-violet-950/60 text-zinc-400`}
      >
        <Package className="w-8 h-8 opacity-40" />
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
}
