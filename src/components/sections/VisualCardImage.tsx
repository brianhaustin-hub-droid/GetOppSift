import React, { useState } from 'react';

interface VisualCardImageProps {
  src: string;
  alt: string;
  fallbackTitle: string;
  className?: string;
}

export function VisualCardImage({
  src,
  alt,
  fallbackTitle,
  className = '',
}: VisualCardImageProps) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div
        className={`w-full h-full flex flex-col items-center justify-center p-6 bg-gradient-to-br from-[#F8F8FF] via-[#F0EBFF] to-white text-center ${className}`}
      >
        <div className="w-12 h-12 rounded-2xl oppsift-primary-gradient mb-3 opacity-90" />
        <p className="font-display text-sm font-semibold text-[#18213F]">
          {fallbackTitle}
        </p>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      loading="lazy"
      onError={() => setFailed(true)}
      className={`w-full h-full object-cover ${className}`}
    />
  );
}
