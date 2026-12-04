import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AlertCircle, Lock, ShieldCheck } from "lucide-react";
import { useAuth } from "../context/AuthContext";

export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      await login(email, password);
      navigate("/dashboard");
    } catch (err) {
      setError(err.message || "Sign in failed.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-navy-950 flex items-center justify-center p-4">
      <div className="w-full max-w-md cyber-card p-8">
        <Link to="/" className="flex items-center gap-2.5 mb-6">
          <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-sky-400 to-blue-600 flex items-center justify-center">
            <ShieldCheck className="w-5 h-5 text-white" />
          </div>
          <div>
            <p className="text-sm font-bold text-white">AEGISMEDIA FORENSICS</p>
            <p className="text-[11px] text-sky-400">Analyst Authentication</p>
          </div>
        </Link>

        <h1 className="text-2xl font-bold text-white">Sign In</h1>
        <p className="text-sm text-slate-400 mt-1 mb-6">
          Access your media provenance vault and forensic tools.
        </p>

        {error && (
          <div className="mb-4 p-3 rounded-lg bg-rose-500/15 border border-rose-400/30 text-rose-200 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">Email Address</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="analyst@forensics.org"
              className="cyber-input"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">Password</label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="cyber-input"
            />
          </div>
          <button type="submit" disabled={submitting} className="cyber-btn-primary w-full py-2.5">
            <Lock className="w-4 h-4" />
            {submitting ? "Authenticating..." : "Sign In"}
          </button>
        </form>

        <p className="text-xs text-slate-400 text-center mt-6">
          Need an analyst account?{" "}
          <Link to="/register" className="text-sky-400 hover:text-sky-300 font-medium">
            Create account
          </Link>
        </p>
      </div>
    </div>
  );
}
