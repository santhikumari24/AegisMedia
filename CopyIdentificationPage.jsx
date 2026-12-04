import React, { useState } from "react";
import { CopyCheck, FileText, Info, Stamp } from "lucide-react";
import { apiRequest, downloadProtectedFile } from "../api/client";
import DropzoneUpload from "../components/common/DropzoneUpload";
import StatusBadge from "../components/common/StatusBadge";

export default function CopyIdentificationPage() {
  const [file, setFile] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);

  const handleCheck = async () => {
    if (!file) return;
    setLoading(true);
    setError("");
    setResult(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await apiRequest("/forensics/identify-copy", { method: "POST", body: fd });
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
        <h1 className="text-2xl font-bold text-white">Unauthorized Copy Identification</h1>
        <p className="text-sm text-slate-400">
          Cross-checks query images against your registered vault using SHA-256, pHash, dHash,
          PyTorch ResNet-50 embeddings, and blind DWT-DCT watermark extraction.
        </p>
      </div>

      <div className="cyber-card p-6 space-y-5">
        <DropzoneUpload
          accept=".jpg,.jpeg,.png"
          label="Drop image to search for exact or visually similar registered copies"
          hint="Supported: JPG, JPEG, PNG"
          selectedFile={file}
          onSelectFile={setFile}
        />
        {error && (
          <div className="p-3 rounded-lg bg-rose-500/15 border border-rose-400/30 text-rose-200 text-xs">
            {error}
          </div>
        )}
        <div className="flex justify-end">
          <button onClick={handleCheck} disabled={!file || loading} className="cyber-btn-primary">
            <CopyCheck className="w-4 h-4" />
            {loading ? "Comparing Fingerprints..." : "Identify Matching Media"}
          </button>
        </div>
      </div>

      {result && (
        <div className="cyber-card p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-3">
                <h2 className="text-xl font-bold text-white">{result.top_classification}</h2>
                <StatusBadge label={`Top Score: ${result.top_score}%`} />
              </div>
              <p className="text-xs font-mono text-slate-400 mt-1">
                Query SHA-256: {result.query_hashes.sha256.slice(0, 24)}... • pHash:{" "}
                {result.query_hashes.phash} • dHash: {result.query_hashes.dhash}
              </p>
            </div>
            <button onClick={handleExportPdf} className="cyber-btn-secondary">
              <FileText className="w-4 h-4" /> Export PDF Report
            </button>
          </div>

          {result.extracted_watermark_media_id && (
            <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-400/25 text-xs text-emerald-200 flex items-center gap-2">
              <Stamp className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>
                Embedded DWT-DCT Watermark Detected:{" "}
                <strong className="font-mono">{result.extracted_watermark_media_id}</strong>
              </span>
            </div>
          )}

          {result.matches.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-400 uppercase tracking-wider">
                    <th className="py-3 px-3">Media ID</th>
                    <th className="py-3 px-3">Filename</th>
                    <th className="py-3 px-3">Classification</th>
                    <th className="py-3 px-3">Combined</th>
                    <th className="py-3 px-3">SHA-256</th>
                    <th className="py-3 px-3">pHash / dHash</th>
                    <th className="py-3 px-3">ResNet-50</th>
                    <th className="py-3 px-3">Watermark</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {result.matches.map((m) => (
                    <tr key={m.media_id} className="hover:bg-navy-800/40">
                      <td className="py-3 px-3 font-mono text-sky-300">{m.media_id}</td>
                      <td className="py-3 px-3 text-white font-medium">{m.original_filename}</td>
                      <td className="py-3 px-3">
                        <StatusBadge label={m.classification} />
                      </td>
                      <td className="py-3 px-3 font-bold text-white">{m.combined_score}%</td>
                      <td className="py-3 px-3">{m.sha256_match ? "Exact" : "Different"}</td>
                      <td className="py-3 px-3 font-mono">
                        {m.phash_similarity}% / {m.dhash_similarity}%
                      </td>
                      <td className="py-3 px-3 font-mono">
                        {m.embedding_similarity !== null ? `${m.embedding_similarity}%` : "N/A"}
                      </td>
                      <td className="py-3 px-3">
                        {m.watermark_matched ? (
                          <span className="text-emerald-300 font-semibold">Matched</span>
                        ) : (
                          <span className="text-slate-500">—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="text-sm text-slate-400 py-6 text-center">
              No registered media assets matched above threshold in your vault.
            </p>
          )}

          <div className="p-3.5 rounded-xl bg-sky-500/10 border border-sky-400/25 flex items-start gap-2.5 text-xs text-sky-200">
            <Info className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{result.legal_disclaimer}</span>
          </div>
        </div>
      )}
    </div>
  );
}
