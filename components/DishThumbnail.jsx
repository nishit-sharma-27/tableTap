"use client";

import { useEffect, useState } from "react";
import { UtensilsCrossed } from "lucide-react";
import { getOptimizedImageUrl } from "../lib/media";

export default function DishThumbnail({
  src,
  alt = "Dish",
  className = "h-20 w-20",
  iconSize = 22,
  soldOut = false,
}) {
  const optimizedUrl = getOptimizedImageUrl(src);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [optimizedUrl]);

  const showImage = Boolean(optimizedUrl && !failed);

  return (
    <div
      className={`relative shrink-0 overflow-hidden rounded-xl border border-[#E8DCE5] bg-[#FDF2F8] ${className}`}
    >
      {showImage ? (
        <img
          src={optimizedUrl}
          alt={alt}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className={`h-full w-full object-cover ${soldOut ? "grayscale opacity-60" : ""}`}
        />
      ) : (
        <div
          className="flex h-full w-full items-center justify-center text-[#6B214F]/45"
          aria-hidden="true"
        >
          <UtensilsCrossed size={iconSize} strokeWidth={1.75} />
        </div>
      )}
      {soldOut && (
        <div className="absolute inset-0 flex items-center justify-center bg-[#1F131B]/45 p-1">
          <span className="rounded-md bg-white/95 px-1.5 py-0.5 text-[9px] font-black uppercase tracking-wide text-rose-700 shadow-sm">
            Sold Out
          </span>
        </div>
      )}
    </div>
  );
}
