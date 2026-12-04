import React, { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { CheckCircle2, Download, ShieldAlert, Stamp } from "lucide-react";
import { apiRequest, downloadProtectedFile } from "../api/client";
import AuthenticatedImage from "../components/common/AuthenticatedImage";
import DropzoneUpload from "../components/common/DropzoneUpload";
import StatusBadge from "../components/common/StatusBadge";

export default function WatermarkPage() {
  const [searchParams] = useSearchParams();
  const [tab, setTab] = useState("embed");

  // Embed state
  const [images, setImages] = useState([]);
  const [selectedMediaId, setSelectedMediaId] = useState(searchParams.get("mediaId") || "");
  const [strength, setStrength] = useState(18);
  const [embedding, setEmbedding] = useState(false);
  const [embedResult, setEmbedResult] = useState(null);

  // Extract state
  const [extractFile, setExtractFile] = useState(null);
  const [extracting, setExtracting] = useState(false);
  const [extractResult, setExtractResult] = useState(null);

  const [error, setError] = useState("");

  useEffect(() => {
    apiRequest("/media?media_type=image&page_size=50")
      .then((res) => {
        setImages(res.items || []);
        if (!selectedMediaId && res.items?.length) {
          setSelectedMediaId(res.items[0].media_id);
        }
      })
      .catch(() => {});
  }, []);

  const handleEmbed = async () => {
    if (!selectedMediaId) return;
    setEmbedding(true);
    setError("");
    setEmbedResult(null);
    try {
      const res = await apiRequest(`/watermark/embed/${selectedMediaId}`, {
        method: "POST",
        body: JSON.stringify({ strength: Number(strength) }),
      });
      setEmbedResult(res);
    } catch (err) {
      setError(err.message);
    } finally {
      setEmbedding(false);
    }
  };

  const handleDownloadWatermarked = async () => {
    if (!embedResult) return;
    try {
      await downloadProtectedFile(
        embedResult.download_url,
        `${embedResult.media_id}_watermarked.png`
      );
    } catch (err) {
      setError(err.message);
    }
  };

  const handleExtract = async () => {
    if (!extractFile) return;
    setExtracting(true);
    setError("");
    setExtractResult(null);
    try {
      const fd = new FormData();
      fd.append("file", extractFile);
      const res = await apiRequest("/watermark/extract", { method: "POST", body: fd });
      setExtractResult(res);
    } catch (err) {
      setError(err.message);
    } finally {
      setExtracting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white">DWT-DCT Digital Watermarking Studio</h1>
          <p className="text-sm text-slate-400">
            Embed invisible luminance-band watermarks (Haar DWT + 8×8 DCT + CRC-8) and verify ownership blindly.
          </p>
        </div>

        <div className="inline-flex rounded-lg bg-navy-900 border border-sky-400/20 p-1">
          <button
            onClick={() => {
              setTab("embed");
              setError("");
            }}
            className={`px-4 py-1.5 rounded-md text-xs font-semibold transition ${
              tab === "embed" ? "bg-sky-500 text-white" : "text-slate-400 hover:text-white"
            }`}
          >
            Embed Watermark
          </button>
          <button
            onClick={() => {
              setTab("extract");
              setError("");
            }}
            className={`px-4 py-1.5 rounded-md text-xs font-semibold transition ${
              tab === "extract" ? "bg-sky-500 text-white" : "text-slate-400 hover:text-white"
            }`}
          >
            Extract & Verify
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-rose-500/15 border border-rose-400/30 text-rose-200 text-xs">
          {error}
        </div>
      )}

      {tab === "embed" ? (
        <div className="grid lg:grid-cols-2 gap-6">
          <div className="cyber-card p-6 space-y-5">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-2">
                Select Registered Image Asset
              </label>
              <select
                value={selectedMediaId}
                onChange={(e) => setSelectedMediaId(e.target.value)}
                className="cyber-input"
              >
                {images.length === 0 && <option value="">No registered images found</option>}
                {images.map((img) => (
                  <option key={img.media_id} value={img.media_id}>
                    {img.original_filename} ({img.media_id})
                  </option>
                ))}
              </select>
            </div>

            {selectedMediaId && (
              <div className="h-52 rounded-xl overflow-hidden border border-slate-800 bg-navy-950">
                <AuthenticatedImage
                  src={`/api/media/${selectedMediaId}/file`}
                  alt="Selected asset"
                  className="w-full h-full object-contain"
                />
              </div>
            )}

            <div>
              <div className="flex items-center justify-between text-xs mb-1.5">
                <span className="text-slate-300 font-medium">
                  Embedding Strength (Delta α): <span className="text-sky-400 font-mono">{strength}</span>
                </span>
                <span className="text-slate-500">Higher = stronger robustness, lower PSNR</span>
              </div>
              <input
                type="range"
                min="10"
                max="36"
                step="2"
                value={strength}
                onChange={(e) => setStrength(Number(e.target.value))}
                className="w-full accent-sky-400"
              />
            </div>

            <button
              onClick={handleEmbed}
              disabled={!selectedMediaId || embedding}
              className="cyber-btn-primary w-full"
            >
              <Stamp className="w-4 h-4" />
              {embedding ? "Embedding DWT-DCT Payload..." : "Embed Invisible Watermark"}
            </button>
          </div>

          <div className="cyber-card p-6 space-y-4">
            <h2 className="text-base font-semibold text-white">Watermarking Output & Quality Metrics</h2>
            {embedResult ? (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-emerald-300 text-sm font-semibold">
                    <CheckCircle2 className="w-5 h-5" />
                    Watermark Embedded & Round-Trip Verified
                  </div>
                  <StatusBadge label={embedResult.extraction_verified ? "Verified" : "Unverified"} />
                </div>

                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div className="p-3 rounded-lg bg-navy-950 border border-slate-800">
                    <span className="text-slate-400">PSNR Quality</span>
                    <p className="text-lg font-bold text-white mt-0.5">{embedResult.psnr_db} dB</p>
                  </div>
                  <div className="p-3 rounded-lg bg-navy-950 border border-slate-800">
                    <span className="text-slate-400">SSIM Fidelity</span>
                    <p className="text-lg font-bold text-emerald-300 mt-0.5">{embedResult.ssim_score}</p>
                  </div>
                  <div className="p-3 rounded-lg bg-navy-950 border border-slate-800">
                    <span className="text-slate-400">Embedded Payload</span>
                    <p className="text-xs font-mono text-sky-300 mt-1">{embedResult.payload_text}</p>
                  </div>
                  <div className="p-3 rounded-lg bg-navy-950 border border-slate-800">
                    <span className="text-slate-400">Bit Vote Agreement</span>
                    <p className="text-sm font-bold text-white mt-1">{embedResult.bit_accuracy}%</p>
                  </div>
                </div>

                <button onClick={handleDownloadWatermarked} className="cyber-btn-primary w-full">
                  <Download className="w-4 h-4" /> Download Protected Image (PNG)
                </button>
              </div>
            ) : (
              <div className="h-64 flex flex-col items-center justify-center text-center text-slate-500 text-xs px-6">
                <Stamp className="w-10 h-10 mb-3 text-slate-600" />
                Select a registered image and embed the Media ID payload. The system automatically measures
                PSNR/SSIM and runs an immediate blind extraction check.
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="grid lg:grid-cols-2 gap-6">
          <div className="cyber-card p-6 space-y-5">
            <DropzoneUpload
              accept=".jpg,.jpeg,.png"
              label="Drop watermarked or suspect image to extract payload"
              hint="Supported: JPG, JPEG, PNG"
              selectedFile={extractFile}
              onSelectFile={setExtractFile}
            />
            <button
              onClick={handleExtract}
              disabled={!extractFile || extracting}
              className="cyber-btn-primary w-full"
            >
              {extracting ? "Scanning Frequency Subbands..." : "Extract & Verify Watermark"}
            </button>
          </div>

          <div className="cyber-card p-6 space-y-4">
            <h2 className="text-base font-semibold text-white">Extraction & Provenance Verification</h2>
            {extractResult ? (
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {extractResult.watermark_detected ? (
                      <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                    ) : (
                      <ShieldAlert className="w-5 h-5 text-amber-400" />
                    )}
                    <span className="text-sm font-semibold text-white">
                      {extractResult.verification_status}
                    </span>
                  </div>
                  <StatusBadge label={extractResult.valid_crc ? "CRC-8 Valid" : "No CRC Match"} />
                </div>

                <div className="p-4 rounded-xl bg-navy-950 border border-slate-800 space-y-2 text-xs">
                  <p>
                    <span className="text-slate-400">Extracted Payload:</span>{" "}
                    <span className="font-mono text-sky-300">
                      {extractResult.extracted_payload || "None"}
                    </span>
                  </p>
                  <p>
                    <span className="text-slate-400">Matched Registered Asset:</span>{" "}
                    <span className="text-white font-medium">
                      {extractResult.matched_media_id
                        ? `${extractResult.matched_filename} (${extractResult.matched_media_id})`
                        : "No matching asset in your vault"}
                    </span>
                  </p>
                  <p>
                    <span className="text-slate-400">Majority-Vote Bit Confidence:</span>{" "}
                    <span className="text-emerald-300 font-semibold">
                      {extractResult.confidence_score}%
                    </span>
                  </p>
                  <p className="text-slate-400 pt-1 leading-relaxed">{extractResult.notes}</p>
                </div>
              </div>
            ) : (
              <div className="h-56 flex items-center justify-center text-xs text-slate-500 text-center px-6">
                Upload an image to inspect its Haar DWT + 8×8 DCT coefficients and verify CRC-8 watermark integrity.
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
