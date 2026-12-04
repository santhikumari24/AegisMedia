import React, { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Eye, FileText, Film, Search, Trash2, X } from "lucide-react";
import { apiRequest, downloadProtectedFile } from "../api/client";
import AuthenticatedImage from "../components/common/AuthenticatedImage";
import StatusBadge from "../components/common/StatusBadge";

export default function MediaHistoryPage() {
  const [searchParams] = useSearchParams();
  const highlightId = searchParams.get("highlight") || "";

  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [search, setSearch] = useState(highlightId);
  const [mediaType, setMediaType] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [detail, setDetail] = useState(null);

  const fetchHistory = async () => {
    setLoading(true);
    setError("");
    try {
      const qs = new URLSearchParams({
        search,
        media_type: mediaType,
        status: statusFilter,
        page: "1",
        page_size: "30",
      });
      const res = await apiRequest(`/media?${qs.toString()}`);
      setItems(res.items || []);
      setTotal(res.total || 0);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchHistory();
  }, [mediaType, statusFilter]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    fetchHistory();
  };

  const handleDownloadPdf = async (mediaId) => {
    try {
      const rpt = await apiRequest(`/reports/generate?media_id=${mediaId}`, {
        method: "POST",
      });
      await downloadProtectedFile(rpt.download_url, `${rpt.report_id}.pdf`);
    } catch (err) {
      setError(err.message);
    }
  };

  const handleInspect = async (mediaId) => {
    try {
      const data = await apiRequest(`/media/${mediaId}`);
      setDetail(data);
    } catch (err) {
      setError(err.message);
    }
  };

  const handleDelete = async (mediaId) => {
    if (!window.confirm(`Remove media record ${mediaId} and associated vault files?`)) return;
    try {
      await apiRequest(`/media/${mediaId}`, { method: "DELETE" });
      if (detail?.media_id === mediaId) setDetail(null);
      fetchHistory();
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white">Media Registry & Forensic History</h1>
          <p className="text-sm text-slate-400">
            Search, filter, inspect cryptographic fingerprints, and download forensic PDF reports ({total} total).
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="cyber-card p-4">
        <form onSubmit={handleSearchSubmit} className="grid md:grid-cols-4 gap-3">
          <div className="md:col-span-2 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by Media ID (DMF-...) or filename..."
              className="cyber-input pl-9"
            />
          </div>
          <select
            value={mediaType}
            onChange={(e) => setMediaType(e.target.value)}
            className="cyber-input"
          >
            <option value="all">All Media Types</option>
            <option value="image">Images Only</option>
            <option value="video">Videos Only</option>
          </select>
          <div className="flex gap-2">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="cyber-input"
            >
              <option value="all">All Statuses</option>
              <option value="registered">Registered</option>
              <option value="watermarked">Watermarked</option>
              <option value="flagged">Flagged</option>
            </select>
            <button type="submit" className="cyber-btn-primary px-4">
              Search
            </button>
          </div>
        </form>
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-rose-500/15 border border-rose-400/30 text-rose-200 text-xs">
          {error}
        </div>
      )}

      {/* Table / Cards */}
      <div className="cyber-card overflow-hidden">
        {loading ? (
          <div className="p-10 text-center text-sm text-slate-400">Loading media vault...</div>
        ) : items.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-400">
            No matching media records found.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800 bg-navy-950/60 text-slate-400 uppercase tracking-wider">
                  <th className="py-3 px-4">Preview</th>
                  <th className="py-3 px-4">Media ID & File</th>
                  <th className="py-3 px-4">Type / Size</th>
                  <th className="py-3 px-4">Upload Date</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {items.map((item) => (
                  <tr
                    key={item.media_id}
                    className={`hover:bg-navy-800/40 ${
                      highlightId === item.media_id ? "bg-sky-500/10" : ""
                    }`}
                  >
                    <td className="py-3 px-4">
                      <div className="w-14 h-12 rounded-lg overflow-hidden border border-slate-700 bg-navy-950 flex items-center justify-center">
                        {item.media_type === "image" ? (
                          <AuthenticatedImage
                            src={`/api/media/${item.media_id}/file`}
                            alt={item.original_filename}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <Film className="w-5 h-5 text-sky-400" />
                        )}
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <p className="font-mono font-semibold text-sky-300">{item.media_id}</p>
                      <p className="text-slate-200 truncate max-w-[220px]">{item.original_filename}</p>
                    </td>
                    <td className="py-3 px-4 text-slate-300">
                      <span className="uppercase">{item.media_type}</span> •{" "}
                      {item.dimensions.width}×{item.dimensions.height}
                      <p className="text-slate-500">{(item.file_size_bytes / 1024).toFixed(1)} KB</p>
                    </td>
                    <td className="py-3 px-4 text-slate-400">
                      {new Date(item.created_at).toLocaleString()}
                    </td>
                    <td className="py-3 px-4">
                      <StatusBadge label={item.status} />
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center justify-end gap-2">
                        <button
                          onClick={() => handleInspect(item.media_id)}
                          className="p-2 rounded-lg bg-navy-800 hover:bg-navy-700 text-slate-200"
                          title="Inspect Fingerprints & Metadata"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleDownloadPdf(item.media_id)}
                          className="p-2 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 text-sky-300"
                          title="Download Forensic PDF Report"
                        >
                          <FileText className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleDelete(item.media_id)}
                          className="p-2 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-300"
                          title="Delete Media"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Detail Modal */}
      {detail && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="cyber-card max-w-2xl w-full p-6 max-h-[90vh] overflow-y-auto space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div>
                <h3 className="text-lg font-bold text-white">{detail.original_filename}</h3>
                <p className="text-xs font-mono text-sky-300">{detail.media_id}</p>
              </div>
              <button
                onClick={() => setDetail(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-navy-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {detail.fingerprint && (
              <div className="p-4 rounded-xl bg-navy-950 border border-slate-800 text-xs font-mono space-y-1.5 break-all">
                <p>
                  <span className="text-slate-400">SHA-256:</span> {detail.fingerprint.sha256}
                </p>
                <p>
                  <span className="text-slate-400">pHash:</span> {detail.fingerprint.phash} |{" "}
                  <span className="text-slate-400">dHash:</span> {detail.fingerprint.dhash}
                </p>
                <p>
                  <span className="text-slate-400">Embedding:</span>{" "}
                  {detail.fingerprint.embedding_model || "N/A"}
                </p>
              </div>
            )}

            {detail.watermark && (
              <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-400/25 text-xs space-y-1">
                <p className="font-semibold text-emerald-300">DWT-DCT Watermark Record</p>
                <p>
                  Payload: <span className="font-mono">{detail.watermark.payload_text}</span> • PSNR:{" "}
                  {detail.watermark.psnr_db} dB • SSIM: {detail.watermark.ssim_score}
                </p>
              </div>
            )}

            <div className="flex justify-end gap-3 pt-2">
              <button onClick={() => handleDownloadPdf(detail.media_id)} className="cyber-btn-primary">
                <FileText className="w-4 h-4" /> Download Full PDF Report
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
