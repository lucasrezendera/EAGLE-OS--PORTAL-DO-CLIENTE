import React, { useState } from 'react';
import { ImageOff } from 'lucide-react';

export interface MediaFrameProps {
  src?: string;
  alt: string;
  aspect?: '4:3' | '3:4' | '16:9' | 'square';
  className?: string;
  children?: React.ReactNode;
}

export function MediaFrame({
  src,
  alt,
  aspect = '4:3',
  className = '',
  children,
}: MediaFrameProps) {
  const [failed, setFailed] = useState(false);

  const aspectClass =
    aspect === '16:9'
      ? 'aspect-video'
      : aspect === '3:4'
        ? 'aspect-[3/4]'
        : aspect === 'square'
          ? 'aspect-square'
          : 'aspect-[4/3]';

  return (
    <div className={`relative overflow-hidden rounded-[20px] bg-canvas ${aspectClass} ${className}`}>
      {src && !failed ? (
        <img
          src={src}
          alt={alt}
          onError={() => setFailed(true)}
          className="w-full h-full object-cover select-none"
        />
      ) : (
        <div className="w-full h-full flex flex-col items-center justify-center gap-2 text-ink-secondary p-6 text-center">
          <ImageOff className="w-6 h-6 opacity-50" />
          <span className="text-[12px]">Prévia indisponível</span>
        </div>
      )}
      {children}
    </div>
  );
}
