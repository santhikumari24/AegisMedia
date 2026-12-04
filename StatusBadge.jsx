import React from "react";

export default function StatusBadge({ label }) {
  const lower = (label || "").toLowerCase();
  let cls = "bg-slate-800 text-slate-300 border-slate-600/50";

  if (
    lower.includes("verified") ||
    lower.includes("watermarked") ||
    lower.includes("exact match") ||
    lower.includes("low anomaly") ||
    lower.includes("no known")
  ) {
    cls = "bg-emerald-500/15 text-emerald-300 border-emerald-400/30";
  } else if (
    lower.includes("visually similar") ||
    lower.includes("moderate") ||
    lower.includes("registered")
  ) {
    cls = "bg-sky-500/15 text-sky-300 border-sky-400/30";
  }
  if (lower.includes("moderate") || lower.includes("modified") || lower.includes("suspicious")) {
    cls = "bg-amber-500/15 text-amber-300 border-amber-400/30";
  }
  if (lower.includes("high anomaly") || lower.includes("alert") || lower.includes("flagged")) {
    cls = "bg-rose-500/15 text-rose-300 border-rose-400/30";
  }

  return (
    <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium border ${cls}`}>
      {label}
    </span>
  );
}
