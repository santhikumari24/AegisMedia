import React from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  CopyCheck,
  FileCheck2,
  FileText,
  Film,
  Fingerprint,
  Lock,
  ScanSearch,
  ShieldCheck,
  Stamp,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";

const pillars = [
  {
    icon: Stamp,
    title: "Invisible DWT-DCT Watermarking",
    desc: "Embeds a CRC-8 protected Media ID reference inside luminance frequency subbands (Haar 2-level DWT + 8×8 DCT mid-band coefficients) with high perceptual fidelity (PSNR/SSIM) and blind extraction verification.",
  },
  {
    icon: Fingerprint,
    title: "Multi-Layer Media Fingerprinting",
    desc: "Automatically derives cryptographic SHA-256 digests, 64-bit pHash & dHash perceptual fingerprints, EXIF/stream metadata, and 2048-D PyTorch ResNet-50 semantic embeddings on upload.",
  },
  {
    icon: ScanSearch,
    title: "Heuristic & Feature Tamper Analysis",
    desc: "Screens images via Error Level Analysis (ELA), ORB + DBSCAN copy-move clustering, Laplacian noise inconsistency, and reference-assisted SSIM & ResNet-50 spatial feature discrepancy maps.",
  },
];

const steps = [
  {
    step: "01",
    title: "Upload & Auto-Register",
    desc: "Upload JPG, PNG, MP4, or MOV. The backend validates magic bytes, assigns a Media ID, and builds full fingerprints automatically.",
  },
  {
    step: "02",
    title: "Embed Provenance Watermark",
    desc: "Protect registered images with an invisible DWT-DCT watermark and download lossless protected assets.",
  },
  {
    step: "03",
    title: "Inspect Copies & Tampering",
    desc: "Screen suspect files for exact/similar copies, copy-move forgery, ELA anomalies, or unauthorized video frames.",
  },
  {
    step: "04",
    title: "Export Forensic PDF Report",
    desc: "Generate structured, timestamped forensic reports containing hashes, heatmaps, scores, and evidentiary notes.",
  },
];

export default function LandingPage() {
  const { isAuthenticated } = useAuth();

  return (
    <div className="min-h-screen bg-navy-950 text-slate-100">
      {/* Top Navbar */}
      <header className="border-b border-sky-400/15 bg-navy-950/80 backdrop-blur-md sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-sky-400 to-blue-600 flex items-center justify-center">
              <ShieldCheck className="w-5 h-5 text-white" />
            </div>
            <span className="font-bold tracking-wide text-white">AEGISMEDIA FORENSICS</span>
          </div>
          <div className="flex items-center gap-3">
            {isAuthenticated ? (
              <Link to="/dashboard" className="cyber-btn-primary">
                Open Dashboard <ArrowRight className="w-4 h-4" />
              </Link>
            ) : (
              <>
                <Link to="/login" className="cyber-btn-secondary">
                  Sign In
                </Link>
                <Link to="/register" className="cyber-btn-primary">
                  Get Started <ArrowRight className="w-4 h-4" />
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="relative overflow-hidden border-b border-sky-400/10">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_rgba(56,189,248,0.16),_transparent_60%)] pointer-events-none" />
        <div className="max-w-7xl mx-auto px-6 py-20 lg:py-28 relative">
          <div className="max-w-3xl">
            <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-sky-500/10 border border-sky-400/30 text-sky-300 text-xs font-semibold tracking-wide uppercase mb-6">
              <Lock className="w-3.5 h-3.5" /> Intelligent Digital Media Forensics Suite
            </span>
            <h1 className="text-4xl lg:text-5xl font-extrabold text-white tracking-tight leading-tight">
              Digital Media Forensics Platform for{" "}
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-sky-400 to-blue-500">
                Watermarking, Provenance & Tamper Detection
              </span>
            </h1>
            <p className="mt-6 text-lg text-slate-300 leading-relaxed">
              Register images and videos with automated cryptographic & perceptual fingerprinting, embed
              invisible DWT-DCT ownership watermarks, inspect suspicious tampering heatmaps, and trace
              unauthorized copies with AI-assisted visual similarity and FFmpeg frame analysis.
            </p>
            <div className="mt-9 flex flex-wrap gap-4">
              <Link to={isAuthenticated ? "/dashboard" : "/register"} className="cyber-btn-primary px-6 py-3 text-base">
                Get Started <ArrowRight className="w-4 h-4" />
              </Link>
              <Link to="/login" className="cyber-btn-secondary px-6 py-3 text-base">
                Analyst Sign In
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Core Forensic Technologies */}
      <section className="max-w-7xl mx-auto px-6 py-16">
        <div className="mb-10">
          <h2 className="text-2xl font-bold text-white">Core Forensic Capabilities</h2>
          <p className="text-slate-400 text-sm mt-1">
            Built on deterministic signal processing, cryptographic digests, and deep visual embeddings.
          </p>
        </div>
        <div className="grid md:grid-cols-3 gap-6">
          {pillars.map(({ icon: Icon, title, desc }) => (
            <div key={title} className="cyber-card p-6 hover:border-sky-400/35 transition">
              <div className="w-11 h-11 rounded-xl bg-sky-500/15 border border-sky-400/25 flex items-center justify-center text-sky-400 mb-4">
                <Icon className="w-5 h-5" />
              </div>
              <h3 className="text-lg font-semibold text-white mb-2">{title}</h3>
              <p className="text-sm text-slate-400 leading-relaxed">{desc}</p>
            </div>
          ))}
        </div>

        {/* Additional Feature Pills */}
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 mt-8">
          {[
            { icon: CopyCheck, label: "4-Tier Copy Classification" },
            { icon: Film, label: "FFmpeg Frame-Level Video Scan" },
            { icon: FileText, label: "Downloadable Forensic PDF Reports" },
            { icon: FileCheck2, label: "Zero Manual Hash Entry Required" },
          ].map(({ icon: Icon, label }) => (
            <div
              key={label}
              className="flex items-center gap-3 px-4 py-3.5 rounded-xl bg-navy-900/60 border border-slate-800 text-sm text-slate-200"
            >
              <Icon className="w-4 h-4 text-sky-400 shrink-0" />
              <span>{label}</span>
            </div>
          ))}
        </div>
      </section>

      {/* Workflow */}
      <section className="border-t border-sky-400/10 bg-navy-900/35">
        <div className="max-w-7xl mx-auto px-6 py-16">
          <h2 className="text-2xl font-bold text-white mb-8">How the Platform Works</h2>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {steps.map((s) => (
              <div key={s.step} className="cyber-card p-5">
                <span className="font-mono text-xs font-bold text-sky-400">STEP {s.step}</span>
                <h3 className="text-base font-semibold text-white mt-2 mb-2">{s.title}</h3>
                <p className="text-xs text-slate-400 leading-relaxed">{s.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
