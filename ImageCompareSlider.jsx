import React, { useState } from "react";
import AuthenticatedImage from "./AuthenticatedImage";

export default function ImageCompareSlider({
  leftSrc,
  rightSrc,
  leftLabel = "Original / Reference",
  rightLabel = "Forensic Overlay",
}) {
  const [pos, setPos] = useState(50);

  return (
    <div className="space-y-2">
      <div className="relative w-full h-80 rounded-xl overflow-hidden border border-sky-400/20 bg-navy-950 select-none">
        <AuthenticatedImage
          src={rightSrc}
          alt={rightLabel}
          className="w-full h-full object-contain"
        />
        <div
          className="absolute inset-0 overflow-hidden"
          style={{ clipPath: `inset(0 ${100 - pos}% 0 0)` }}
        >
          <AuthenticatedImage
            src={leftSrc}
            alt={leftLabel}
            className="w-full h-full object-contain"
          />
        </div>
        <div
          className="absolute top-0 bottom-0 w-0.5 bg-sky-400 shadow-[0_0_10px_#38bdf8]"
          style={{ left: `${pos}%` }}
        />
        <span className="absolute top-2 left-2 px-2 py-0.5 rounded bg-navy-950/85 text-[11px] font-medium text-sky-300 border border-sky-400/30">
          {leftLabel}
        </span>
        <span className="absolute top-2 right-2 px-2 py-0.5 rounded bg-navy-950/85 text-[11px] font-medium text-amber-300 border border-amber-400/30">
          {rightLabel}
        </span>
      </div>
      <div className="flex items-center gap-3">
        <span className="text-xs text-slate-400">{leftLabel}</span>
        <input
          type="range"
          min="0"
          max="100"
          value={pos}
          onChange={(e) => setPos(Number(e.target.value))}
          className="flex-1 accent-sky-400 cursor-pointer"
        />
        <span className="text-xs text-slate-400">{rightLabel}</span>
      </div>
    </div>
  );
}
