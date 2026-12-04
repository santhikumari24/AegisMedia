import React from "react";

export default function StatCard({ title, value, subtitle, icon: Icon, accent = "sky" }) {
  const accents = {
    sky: "from-sky-500/20 to-blue-600/5 border-sky-400/25 text-sky-400",
    emerald: "from-emerald-500/20 to-emerald-600/5 border-emerald-400/25 text-emerald-400",
    amber: "from-amber-500/20 to-amber-600/5 border-amber-400/25 text-amber-400",
    rose: "from-rose-500/20 to-rose-600/5 border-rose-400/25 text-rose-400",
  };

  return (
    <div className="cyber-card p-5 relative overflow-hidden">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">{title}</p>
          <p className="text-3xl font-bold text-white mt-2 tabular-nums">{value}</p>
          {subtitle && <p className="text-xs text-slate-400 mt-1.5">{subtitle}</p>}
        </div>
        {Icon && (
          <div className={`p-3 rounded-xl bg-gradient-to-br border ${accents[accent] || accents.sky}`}>
            <Icon className="w-5 h-5" />
          </div>
        )}
      </div>
    </div>
  );
}
