import React, { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { AlertTriangle, Clock, FileText, Film } from "lucide-react";
import { apiRequest, downloadProtectedFile } from "../api/client";
import AuthenticatedImage from "../components/common/AuthenticatedImage";
import DropzoneUpload from "../components/common/DropzoneUpload";
import StatusBadge from "../components/common/StatusBadge";

export default function VideoAnalysisPage() {
  const [searchParams] = useSearchParams();
  const [videos, setVideos] = useState([]);
  const [selectedMediaId, setSelectedMediaId] = useState(searchParams.get("mediaId") || "");
  const [uploadFile, setUploadFile] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);

  useEffect(() => {
    apiRequest("/media?media_type=video&page_size=50")
      .then((res) => setVideos(res.items || []))
      .catch(() => {});
  }, []);

  const handleAnalyze = async () => {
    if (!uploadFile && !selectedMediaId) return;
    setLoading(true);
    setError("");
    setResult(null);
    try {
      const fd = new FormData();
      if (uploadFile) {
        fd.append("file", uploadFile);
      } else {
        fd.append("media_id", selectedMediaId);
      }
      const res = await apiRequest("/video/analyze", { method: "POST", body: fd });
      setResult(res);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleExportPdf = async () => {
    if (!result) return;
    try {
      const rpt = await apiRequest(`/reports/generate?analysis_id=${result.analysis_id}`, {
        method: "POST",
      });
      await downloadProtectedFile(rpt.download_url, `${rpt.report_id}.pdf`);
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white">Video Frame Forensics (FFmpeg)</h1>
        <p className="text-sm text-slate-400">
          Extracts video metadata and keyframes via FFmpeg, builds per-frame SHA-256 / pHash / dHash /
          ResNet-50 signatures, and reports suspicious registered matches with exact timestamps.
        </p>
      </div>

      <div className="cyber-card p-6 space-y-5">
        <div className="grid lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2">
            <DropzoneUpload
              accept=".mp4,.mov"
              label="Drop MP4 or MOV video to analyze frame-by-frame"
              hint="Supported: MP4, MOV"
              selectedFile={uploadFile}
              onSelectFile={(f) => {
                setUploadFile(f);
                setSelectedMediaId("");
              }}
            />
          </div>
          <div className="flex flex-col justify-between space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Or Analyze Registered Video
              </label>
              <select
                value={selectedMediaId}
                onChange={(e) => {
                  setSelectedMediaId(e.target.value);
                  if (e.target.value) setUploadFile(null);
                }}
                className="cyber-input"
              >
                <option value="">Select registered video...</option>
                {videos.map((v) => (
                  <option key={v.media_id} value={v.media_id}>
                    {v.original_filename} ({v.media_id})
                  </option>
                ))}
              </select>
            </div>
            <button
              onClick={handleAnalyze}
              disabled={(!uploadFile && !selectedMediaId) || loading}
              className="cyber-btn-primary w-full"
            >
              <Film className="w-4 h-4" />
              {loading ? "Extracting & Scanning Frames..." : "Run Video Frame Analysis"}
            </button>
          </div>
        </div>
        {error && (
          <div className="p-3 rounded-lg bg-rose-500/15 border border-rose-400/30 text-rose-200 text-xs">
            {error}
          </div>
        )}
      </div>

      {result && (
        <div className="space-y-6">
          <div className="cyber-card p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-3">
                  <h2 className="text-lg font-bold text-white">{result.classification}</h2>
                  <StatusBadge
                    label={
                      result.suspicious_frames_count > 0
                        ? `${result.suspicious_frames_count} Flagged`
                        : "Clean Scan"
                    }
                  />
                </div>
                <p className="text-xs text-slate-400 mt-1">
                  File: {result.filename} • Engine: {result.ffmpeg_used} •{" "}
                  {result.total_frames_extracted} sampled frames
                </p>
              </div>
              <button onClick={handleExportPdf} className="cyber-btn-secondary">
                <FileText className="w-4 h-4" /> Export Forensic PDF
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div className="p-3 rounded-lg bg-navy-950 border border-slate-800">
                <span className="text-slate-400">Resolution</span>
                <p className="text-white font-semibold mt-0.5">
                  {result.metadata.width} × {result.metadata.height}
                </p>
              </div>
              <div className="p-3 rounded-lg bg-navy-950 border border-slate-800">
                <span className="text-slate-400">Duration</span>
                <p className="text-white font-semibold mt-0.5">{result.metadata.duration_seconds}s</p>
              </div>
              <div className="p-3 rounded-lg bg-navy-950 border border-slate-800">
                <span className="text-slate-400">Frame Rate (FPS)</span>
                <p className="text-white font-semibold mt-0.5">{result.metadata.fps}</p>
              </div>
              <div className="p-3 rounded-lg bg-navy-950 border border-slate-800">
                <span className="text-slate-400">Codec FourCC</span>
                <p className="text-white font-mono mt-0.5">{result.metadata.codec_fourcc}</p>
              </div>
            </div>
          </div>

          {result.suspicious_frames.length > 0 && (
            <div className="cyber-card p-6 border-amber-400/30 space-y-4">
              <h3 className="text-base font-bold text-amber-300 flex items-center gap-2">
                <AlertTriangle className="w-5 h-5" /> Suspicious Frame Matches with Timestamps
              </h3>
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {result.suspicious_frames.map((fr) => (
                  <div
                    key={fr.frame_index}
                    className="rounded-xl bg-navy-950 border border-amber-400/25 overflow-hidden"
                  >
                    <AuthenticatedImage
                      src={fr.thumbnail_url}
                      alt={`Frame ${fr.frame_index}`}
                      className="w-full h-36 object-cover"
                    />
                    <div className="p-3 space-y-1 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-amber-300 flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5" /> {fr.timestamp_formatted}
                        </span>
                        <span className="font-bold text-white">{fr.similarity_score}%</span>
                      </div>
                      <p className="text-slate-300 truncate">
                        Matched: <span className="font-mono text-sky-300">{fr.matched_media_id}</span>
                      </p>
                      <p className="text-[11px] text-slate-400">{fr.flag_reason}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="cyber-card p-6 space-y-4">
            <h3 className="text-sm font-semibold text-white">
              Extracted Sampled Frames ({result.frames.length})
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3">
              {result.frames.map((fr) => (
                <div
                  key={fr.frame_index}
                  className="rounded-lg bg-navy-950 border border-slate-800 overflow-hidden"
                >
                  <AuthenticatedImage
                    src={fr.thumbnail_url}
                    alt={`Frame ${fr.frame_index}`}
                    className="w-full h-24 object-cover"
                  />
                  <div className="p-2 text-[10px] font-mono text-slate-400">
                    <p className="text-slate-200">
                      #{fr.frame_index} • {fr.timestamp_formatted}
                    </p>
                    <p className="truncate">pH: {fr.phash}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
