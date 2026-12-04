import React, { useEffect, useState } from "react";
import { AlertTriangle, FileText, Info, ScanSearch } from "lucide-react";
import { apiRequest, downloadProtectedFile } from "../api/client";
import AuthenticatedImage from "../components/common/AuthenticatedImage";
import DropzoneUpload from "../components/common/DropzoneUpload";
import ImageCompareSlider from "../components/common/ImageCompareSlider";
import StatusBadge from "../components/common/StatusBadge";

export default function TamperingPage() {
  const [suspectFile, setSuspectFile] = useState(null);
  const [registeredImages, setRegisteredImages] = useState([]);
  const [referenceMediaId, setReferenceMediaId] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);
  const [activeArtifact, setActiveArtifact] = useState("ela_heatmap");

  useEffect(() => {
    apiRequest("/media?media_type=image&page_size=50")
      .then((res) => setRegisteredImages(res.items || []))
      .catch(() => {});
  }, []);

  const handleAnalyze = async () => {
    if (!suspectFile) return;
    setLoading(true);
    setError("");
    setResult(null);
    try {
      const fd = new FormData();
      fd.append("file", suspectFile);
      if (referenceMediaId) {
        fd.append("reference_media_id", referenceMediaId);
      }
      const res = await apiRequest("/forensics/tamper", { method: "POST", body: fd });
      setResult(res);
      setActiveArtifact(res.artifacts.reference_diff_map ? "reference_diff_map" : "ela_heatmap");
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

  const artifactLabels = {
    ela_heatmap: "Error Level Analysis (ELA)",
    copy_move_map: "Copy-Move Clusters (ORB)",
    noise_map: "Laplacian Noise Map",
    reference_diff_map: "Reference Pixel/SSIM Diff",
    deep_feature_diff_map: "ResNet-50 Spatial Feature Diff",
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white">Tampering & Manipulation Analysis</h1>
        <p className="text-sm text-slate-400">
          Multi-method inspection combining heuristic forensic signals (ELA, ORB copy-move clustering,
          noise variance) and optional reference-assisted SSIM + ResNet-50 spatial feature maps.
        </p>
      </div>

      <div className="cyber-card p-6 space-y-5">
        <div className="grid lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2">
            <DropzoneUpload
              accept=".jpg,.jpeg,.png"
              label="Drop suspect image to inspect for manipulation"
              hint="Supported: JPG, JPEG, PNG"
              selectedFile={suspectFile}
              onSelectFile={setSuspectFile}
            />
          </div>
          <div className="flex flex-col justify-between space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Optional: Compare Against Registered Original
              </label>
              <select
                value={referenceMediaId}
                onChange={(e) => setReferenceMediaId(e.target.value)}
                className="cyber-input"
              >
                <option value="">Blind Single-Image Scan (No Reference)</option>
                {registeredImages.map((img) => (
                  <option key={img.media_id} value={img.media_id}>
                    {img.original_filename} ({img.media_id})
                  </option>
                ))}
              </select>
              <p className="text-[11px] text-slate-500 mt-2">
                Selecting a reference enables aligned SSIM diff & PyTorch ResNet-50 spatial discrepancy localization.
              </p>
            </div>
            <button
              onClick={handleAnalyze}
              disabled={!suspectFile || loading}
              className="cyber-btn-primary w-full"
            >
              <ScanSearch className="w-4 h-4" />
              {loading ? "Running Forensic Filters..." : "Run Tampering Analysis"}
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
          <div className="cyber-card p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-3">
                  <h2 className="text-lg font-bold text-white">{result.classification}</h2>
                  <StatusBadge label={`Anomaly Score: ${result.anomaly_score}/100`} />
                </div>
                <p className="text-xs font-mono text-slate-400 mt-1">
                  Analysis ID: {result.analysis_id} • Resolution: {result.suspect_dimensions.width} ×{" "}
                  {result.suspect_dimensions.height}
                </p>
              </div>
              <button onClick={handleExportPdf} className="cyber-btn-secondary">
                <FileText className="w-4 h-4" /> Export Forensic PDF
              </button>
            </div>

            {/* Map Selector Tabs */}
            <div className="flex flex-wrap gap-2">
              {Object.entries(result.artifacts)
                .filter(([key]) => key !== "suspect_image")
                .map(([key]) => (
                  <button
                    key={key}
                    onClick={() => setActiveArtifact(key)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition ${
                      activeArtifact === key
                        ? "bg-sky-500/20 border-sky-400 text-sky-300"
                        : "bg-navy-950 border-slate-800 text-slate-400 hover:text-white"
                    }`}
                  >
                    {artifactLabels[key] || key}
                  </button>
                ))}
            </div>

            {/* Interactive Slider + Side-by-side */}
            <div className="grid lg:grid-cols-2 gap-6">
              <div>
                <p className="text-xs font-semibold text-slate-300 mb-2">
                  Interactive Comparison Slider (Suspect vs.{" "}
                  {artifactLabels[activeArtifact] || activeArtifact})
                </p>
                <ImageCompareSlider
                  leftSrc={
                    result.reference_media_id
                      ? `/api/media/${result.reference_media_id}/file`
                      : result.artifacts.suspect_image
                  }
                  rightSrc={result.artifacts[activeArtifact]}
                  leftLabel={result.reference_media_id ? "Registered Original" : "Submitted Image"}
                  rightLabel={artifactLabels[activeArtifact] || "Heatmap"}
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-xl border border-slate-800 bg-navy-950 p-2 flex flex-col">
                  <span className="text-[11px] text-slate-400 mb-1.5">Submitted Suspect</span>
                  <AuthenticatedImage
                    src={result.artifacts.suspect_image}
                    alt="Suspect"
                    className="w-full h-64 object-contain rounded-lg"
                  />
                </div>
                <div className="rounded-xl border border-slate-800 bg-navy-950 p-2 flex flex-col">
                  <span className="text-[11px] text-amber-300 mb-1.5">
                    {artifactLabels[activeArtifact] || activeArtifact}
                  </span>
                  <AuthenticatedImage
                    src={result.artifacts[activeArtifact]}
                    alt="Forensic Heatmap"
                    className="w-full h-64 object-contain rounded-lg"
                  />
                </div>
              </div>
            </div>

            {/* Metrics Breakdown: Clearly separated Heuristic vs Reference/AI */}
            <div className="grid md:grid-cols-3 gap-4 text-xs">
              <div className="p-4 rounded-xl bg-navy-950 border border-slate-800 space-y-1.5">
                <p className="font-semibold text-sky-300">Heuristic: Error Level Analysis</p>
                <p className="text-slate-400">
                  Mean Residual: <span className="text-white">{result.heuristic_signals.ela.mean_residual}</span>
                </p>
                <p className="text-slate-400">
                  99th Percentile: <span className="text-white">{result.heuristic_signals.ela.p99_residual}</span>
                </p>
                <p className="text-slate-400">
                  High-Residual Area:{" "}
                  <span className="text-amber-300">{result.heuristic_signals.ela.high_residual_area_pct}%</span>
                </p>
              </div>

              <div className="p-4 rounded-xl bg-navy-950 border border-slate-800 space-y-1.5">
                <p className="font-semibold text-sky-300">Heuristic: Copy-Move & Noise</p>
                <p className="text-slate-400">
                  ORB Clusters:{" "}
                  <span className="text-white">
                    {result.heuristic_signals.copy_move.candidate_clusters} (
                    {result.heuristic_signals.copy_move.matched_pairs} pairs)
                  </span>
                </p>
                <p className="text-slate-400">
                  Copy-Move Flagged:{" "}
                  <span className={result.heuristic_signals.copy_move.copy_move_suspected ? "text-rose-300 font-semibold" : "text-emerald-300"}>
                    {result.heuristic_signals.copy_move.copy_move_suspected ? "Yes" : "No"}
                  </span>
                </p>
                <p className="text-slate-400">
                  Noise Outlier Blocks:{" "}
                  <span className="text-white">{result.heuristic_signals.noise_consistency.outlier_block_pct}%</span>
                </p>
              </div>

              <div className="p-4 rounded-xl bg-navy-950 border border-slate-800 space-y-1.5">
                <p className="font-semibold text-emerald-300">Reference & Deep Feature (ResNet-50)</p>
                {result.reference_comparison ? (
                  <>
                    <p className="text-slate-400">
                      Reference SSIM:{" "}
                      <span className="text-white">{result.reference_comparison.ssim_score}</span>
                    </p>
                    <p className="text-slate-400">
                      Modified Area:{" "}
                      <span className="text-amber-300">{result.reference_comparison.modified_area_pct}%</span>
                    </p>
                    {result.deep_feature_analysis && (
                      <p className="text-slate-400">
                        ResNet-50 Feature Dist:{" "}
                        <span className="text-sky-300">{result.deep_feature_analysis.mean_feature_distance}</span>
                      </p>
                    )}
                  </>
                ) : (
                  <p className="text-slate-500">
                    No registered reference selected. Metrics above are blind single-image heuristics.
                  </p>
                )}
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-400/25 flex items-start gap-2.5 text-xs text-amber-200">
              <Info className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{result.methodology_note}</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
