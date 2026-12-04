import React, { useState } from "react";
import { Link } from "react-router-dom";
import { CheckCircle2, Cpu, FileText, Fingerprint, Stamp, Upload } from "lucide-react";
import { apiRequest, downloadProtectedFile } from "../api/client";
import DropzoneUpload from "../components/common/DropzoneUpload";
import AuthenticatedImage from "../components/common/AuthenticatedImage";
import StatusBadge from "../components/common/StatusBadge";

export default function UploadRegisterPage() {
  const [file, setFile] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [registered, setRegistered] = useState(null);

  const handleUpload = async () => {
    if (!file) return;
    setLoading(true);
    setError("");
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await apiRequest("/media/upload", { method: "POST", body: fd });
      setRegistered(res);
    } catch (err) {
      setError(err.message || "Media upload failed.");
    } finally {
      setLoading(false);
    }
  };

  const handleDownloadReport = async () => {
    if (!registered) return;
    try {
      const rpt = await apiRequest(`/reports/generate?media_id=${registered.media_id}`, {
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
        <h1 className="text-2xl font-bold text-white">Media Upload & Provenance Registration</h1>
        <p className="text-sm text-slate-400">
          Automatically validates media, generates a unique Media ID, computes SHA-256, pHash, dHash,
          extracts metadata, and derives PyTorch ResNet-50 visual fingerprints.
        </p>
      </div>

      <div className="cyber-card p-6 space-y-5">
        <DropzoneUpload selectedFile={file} onSelectFile={setFile} />
        {error && (
          <div className="p-3 rounded-lg bg-rose-500/15 border border-rose-400/30 text-rose-200 text-xs">
            {error}
          </div>
        )}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <p className="text-xs text-slate-400">
            No manual hash, key, or Media ID entry required — all cryptographic & perceptual metadata is generated server-side.
          </p>
          <button onClick={handleUpload} disabled={!file || loading} className="cyber-btn-primary">
            <Upload className="w-4 h-4" />
            {loading ? "Extracting Fingerprints..." : "Upload & Register Media"}
          </button>
        </div>
      </div>

      {registered && (
        <div className="cyber-card p-6 border-emerald-400/30 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="w-6 h-6 text-emerald-400" />
              <div>
                <h2 className="text-lg font-bold text-white">Media Registered Successfully</h2>
                <p className="text-xs font-mono text-sky-300">Media ID: {registered.media_id}</p>
              </div>
            </div>
            <StatusBadge label={registered.status} />
          </div>

          <div className="grid md:grid-cols-3 gap-6">
            <div className="rounded-xl overflow-hidden border border-slate-700/80 bg-navy-950 h-56 flex items-center justify-center">
              {registered.media_type === "image" ? (
                <AuthenticatedImage
                  src={`/api/media/${registered.media_id}/file`}
                  alt={registered.original_filename}
                  className="w-full h-full object-contain"
                />
              ) : (
                <div className="text-center p-4">
                  <p className="text-sm font-semibold text-sky-300">Video Registered</p>
                  <p className="text-xs text-slate-400 mt-1">
                    {registered.fingerprint?.frame_count_hashed || 0} keyframes hashed
                  </p>
                  <p className="text-xs text-slate-500 mt-1">
                    Duration: {registered.duration_seconds ?? 0}s
                  </p>
                </div>
              )}
            </div>

            <div className="md:col-span-2 space-y-3">
              <div className="grid sm:grid-cols-2 gap-3 text-xs">
                <div className="p-3 rounded-lg bg-navy-950 border border-slate-800">
                  <span className="text-slate-400">Filename</span>
                  <p className="text-white font-medium mt-0.5 truncate">{registered.original_filename}</p>
                </div>
                <div className="p-3 rounded-lg bg-navy-950 border border-slate-800">
                  <span className="text-slate-400">Resolution & Size</span>
                  <p className="text-white font-medium mt-0.5">
                    {registered.dimensions.width} × {registered.dimensions.height} px •{" "}
                    {(registered.file_size_bytes / 1024).toFixed(1)} KB
                  </p>
                </div>
              </div>

              {registered.fingerprint && (
                <div className="p-4 rounded-xl bg-navy-950 border border-sky-400/20 space-y-2">
                  <p className="text-xs font-semibold text-sky-300 flex items-center gap-1.5">
                    <Fingerprint className="w-4 h-4" /> Generated Digital Fingerprints
                  </p>
                  <div className="text-xs font-mono space-y-1.5 break-all">
                    <p>
                      <span className="text-slate-400">SHA-256:</span>{" "}
                      <span className="text-slate-100">{registered.fingerprint.sha256}</span>
                    </p>
                    <p>
                      <span className="text-slate-400">pHash (64-bit):</span>{" "}
                      <span className="text-emerald-300">{registered.fingerprint.phash}</span>
                      {"  |  "}
                      <span className="text-slate-400">dHash (64-bit):</span>{" "}
                      <span className="text-emerald-300">{registered.fingerprint.dhash}</span>
                    </p>
                    <p className="flex items-center gap-1.5 text-slate-300">
                      <Cpu className="w-3.5 h-3.5 text-sky-400" />
                      Visual Embedding:{" "}
                      {registered.fingerprint.embedding_available
                        ? `${registered.fingerprint.embedding_model} (2048-D L2 Vector Stored)`
                        : "Unavailable"}
                    </p>
                  </div>
                </div>
              )}

              <div className="flex flex-wrap gap-3 pt-1">
                {registered.media_type === "image" && (
                  <Link
                    to={`/watermark?mediaId=${registered.media_id}`}
                    className="cyber-btn-primary"
                  >
                    <Stamp className="w-4 h-4" /> Embed Invisible Watermark
                  </Link>
                )}
                {registered.media_type === "video" && (
                  <Link to={`/video?mediaId=${registered.media_id}`} className="cyber-btn-primary">
                    Run Frame-Level Video Scan
                  </Link>
                )}
                <button onClick={handleDownloadReport} className="cyber-btn-secondary">
                  <FileText className="w-4 h-4" /> Download Provenance PDF
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
