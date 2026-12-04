import React, { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  Activity,
  AlertTriangle,
  Database,
  FileWarning,
  ShieldCheck,
  Upload,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { apiRequest } from "../api/client";
import StatCard from "../components/common/StatCard";
import StatusBadge from "../components/common/StatusBadge";
import DropzoneUpload from "../components/common/DropzoneUpload";

const PIE_COLORS = ["#38BDF8", "#818CF8", "#10B981", "#F59E0B"];

export default function DashboardPage() {
  const navigate = useNavigate();
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [quickFile, setQuickFile] = useState(null);
  const [uploading, setUploading] = useState(false);

  const loadStats = async () => {
    setLoading(true);
    try {
      const data = await apiRequest("/dashboard/stats");
      setStats(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadStats();
  }, []);

  const handleQuickUpload = async () => {
    if (!quickFile) return;
    setUploading(true);
    setError("");
    try {
      const fd = new FormData();
      fd.append("file", quickFile);
      const created = await apiRequest("/media/upload", { method: "POST", body: fd });
      setQuickFile(null);
      navigate(`/history?highlight=${created.media_id}`);
    } catch (err) {
      setError(err.message);
    } finally {
      setUploading(false);
    }
  };

  const analysisChartData = stats
    ? [
        { name: "Tampering", value: stats.analysis_breakdown.tampering || 0 },
        { name: "Copy ID", value: stats.analysis_breakdown.copy_identification || 0 },
        { name: "Watermark", value: stats.analysis_breakdown.watermark_verify || 0 },
        { name: "Video", value: stats.analysis_breakdown.video_analysis || 0 },
      ]
    : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white">Forensics Command Dashboard</h1>
          <p className="text-sm text-slate-400">
            Live overview of registered media, watermark integrity, copy matches, and tampering alerts.
          </p>
        </div>
        <Link to="/upload" className="cyber-btn-primary">
          <Upload className="w-4 h-4" /> Register New Media
        </Link>
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-rose-500/15 border border-rose-400/30 text-rose-200 text-xs">
          {error}
        </div>
      )}

      {loading && !stats ? (
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="cyber-card h-28 animate-pulse bg-navy-800/50" />
          ))}
        </div>
      ) : (
        <>
          {/* KPI Cards */}
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard
              title="Registered Media"
              value={stats?.total_registered_media ?? 0}
              subtitle={`${stats?.media_breakdown?.images ?? 0} images • ${stats?.media_breakdown?.videos ?? 0} videos`}
              icon={Database}
              accent="sky"
            />
            <StatCard
              title="Watermark Verified"
              value={stats?.total_verified_media ?? 0}
              subtitle="Protected with DWT-DCT"
              icon={ShieldCheck}
              accent="emerald"
            />
            <StatCard
              title="Suspicious Matches"
              value={stats?.total_suspicious_matches ?? 0}
              subtitle="Copy & video frame flags"
              icon={FileWarning}
              accent="amber"
            />
            <StatCard
              title="Tampering Alerts"
              value={stats?.total_tampering_alerts ?? 0}
              subtitle="Moderate / High anomaly scans"
              icon={AlertTriangle}
              accent="rose"
            />
          </div>

          {/* Charts + Quick Upload */}
          <div className="grid lg:grid-cols-3 gap-6">
            <div className="cyber-card p-5 lg:col-span-2">
              <h2 className="text-sm font-semibold text-white mb-4">
                7-Day Registrations & Forensic Scans
              </h2>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={stats?.daily_activity || []}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                    <XAxis dataKey="date" stroke="#94a3b8" fontSize={12} />
                    <YAxis stroke="#94a3b8" fontSize={12} allowDecimals={false} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "#0b132b",
                        border: "1px solid rgba(56,189,248,0.3)",
                        borderRadius: "8px",
                        fontSize: "12px",
                      }}
                    />
                    <Bar dataKey="registrations" name="Registrations" fill="#38BDF8" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="analyses" name="Forensic Scans" fill="#6366F1" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="cyber-card p-5 flex flex-col justify-between">
              <div>
                <h2 className="text-sm font-semibold text-white mb-2">Quick Media Registration</h2>
                <p className="text-xs text-slate-400 mb-4">
                  Drop an image or video to immediately generate SHA-256, pHash, dHash & ResNet-50 fingerprints.
                </p>
                <DropzoneUpload
                  selectedFile={quickFile}
                  onSelectFile={setQuickFile}
                  label="Drop file for quick registration"
                />
              </div>
              <button
                onClick={handleQuickUpload}
                disabled={!quickFile || uploading}
                className="cyber-btn-primary w-full mt-4"
              >
                {uploading ? "Processing Fingerprints..." : "Register Automatically"}
              </button>
            </div>
          </div>

          {/* Analysis Breakdown + Recent Activity */}
          <div className="grid lg:grid-cols-3 gap-6">
            <div className="cyber-card p-5">
              <h2 className="text-sm font-semibold text-white mb-3">Module Usage Breakdown</h2>
              <div className="h-52">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={analysisChartData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={46}
                      outerRadius={76}
                      paddingAngle={4}
                    >
                      {analysisChartData.map((entry, idx) => (
                        <Cell key={entry.name} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "#0b132b",
                        border: "1px solid rgba(56,189,248,0.3)",
                        borderRadius: "8px",
                        fontSize: "12px",
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="grid grid-cols-2 gap-2 mt-2 text-xs">
                {analysisChartData.map((d, idx) => (
                  <div key={d.name} className="flex items-center gap-2 text-slate-300">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: PIE_COLORS[idx % PIE_COLORS.length] }}
                    />
                    <span className="truncate">{d.name}: {d.value}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="cyber-card p-5 lg:col-span-2">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-sm font-semibold text-white flex items-center gap-2">
                  <Activity className="w-4 h-4 text-sky-400" /> Recent Forensic Activity
                </h2>
                <Link to="/history" className="text-xs text-sky-400 hover:text-sky-300">
                  View All Media →
                </Link>
              </div>
              {stats?.recent_activity?.length ? (
                <div className="divide-y divide-slate-800/80 max-h-64 overflow-y-auto pr-1">
                  {stats.recent_activity.map((log) => (
                    <div key={log.log_id} className="py-2.5 flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-slate-200">{log.summary}</p>
                        <p className="text-[11px] font-mono text-slate-500 mt-0.5">
                          {log.action} • {new Date(log.created_at).toLocaleString()}
                        </p>
                      </div>
                      <StatusBadge label={log.status} />
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-400 py-8 text-center">
                  No forensic events recorded yet. Upload your first asset to begin.
                </p>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
