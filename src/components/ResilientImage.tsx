import { useState } from 'react';
import { Coffee } from 'lucide-react';

interface ResilientImageProps {
  src: string;
  alt: string;
  className?: string;
}

export function ResilientImage({ src, alt, className = '' }: ResilientImageProps) {
  const [failed, setFailed] = useState(false);

  if (failed || !src) {
    return (
      <div
        aria-label={alt}
        className={`flex flex-col items-center justify-center bg-stone-100 text-stone-400 p-4 text-center ${className}`}
      >
        <Coffee className="h-7 w-7 mb-2 text-stone-400" aria-hidden="true" />
        <span className="text-xs font-medium text-stone-500 max-w-[18ch] truncate">
          {alt}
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
}
