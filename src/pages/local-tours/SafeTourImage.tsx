import { useState } from "react";
import { DEFAULT_TOUR_FALLBACK_IMAGE, resolveSafeImageUrl } from "./utils";

interface SafeTourImageProps {
  src?: string | null;
  alt: string;
  fallback?: string;
  className?: string;
  loading?: "lazy" | "eager";
}

export default function SafeTourImage({
  src,
  alt,
  fallback = DEFAULT_TOUR_FALLBACK_IMAGE,
  className = "",
  loading = "lazy",
}: SafeTourImageProps) {
  const safeSrc = resolveSafeImageUrl(src, fallback);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const effectiveSrc = failedSrc === safeSrc ? fallback : safeSrc;

  return (
    <img
      src={effectiveSrc}
      alt={alt}
      loading={loading}
      onError={() => {
        if (effectiveSrc !== fallback) {
          setFailedSrc(safeSrc);
        }
      }}
      className={className}
    />
  );
}
