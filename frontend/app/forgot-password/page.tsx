"use client";

import { useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";

export default function ForgotPasswordPage() {
  const [step, setStep] = useState<"request" | "reset" | "done">("request");
  const [email, setEmail] = useState("");
  const [token, setToken] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [devHint, setDevHint] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function handleRequestReset(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const res = await api.forgotPassword(email);
      setInfoMsg(res.message || "If an active account matches that email, reset instructions were issued.");
      if (res.dev_reset_token) {
        setDevHint(res.dev_reset_token);
        setToken(res.dev_reset_token);
      }
      setStep("reset");
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to initiate password reset");
    } finally {
      setBusy(false);
    }
  }

  async function handleConfirmReset(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await api.resetPassword(token, newPassword);
      setStep("done");
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Could not reset password");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#f4f6fa] text-[#1e2432] flex items-center justify-center p-6">
      <div className="w-full max-w-md bg-white rounded-3xl p-8 border border-slate-200 shadow-xl space-y-6">
        <div className="text-center space-y-1">
          <div className="h-10 w-10 mx-auto rounded-xl bg-[#423A8E] flex items-center justify-center font-extrabold text-sm text-white">
            CP
          </div>
          <h1 className="text-xl font-extrabold pt-2">Reset CampusPulse Password</h1>
          <p className="text-xs text-slate-500">
            Self-service single-use token recovery for institution accounts.
          </p>
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-[#DC3545]/10 border border-[#DC3545]/25 text-[#DC3545] text-xs font-semibold">
            {error}
          </div>
        )}

        {infoMsg && step !== "done" && (
          <div className="p-3 rounded-xl bg-[#423A8E]/10 border border-[#423A8E]/25 text-[#423A8E] text-xs font-medium space-y-1">
            <p>{infoMsg}</p>
            {devHint && (
              <p className="font-mono text-[10px] break-all bg-white/80 p-2 rounded border border-[#423A8E]/20">
                Dev Reset Token: {devHint}
              </p>
            )}
          </div>
        )}

        {step === "request" && (
          <form onSubmit={handleRequestReset} className="space-y-4">
            <div>
              <label htmlFor="reset-email" className="block text-xs font-bold text-slate-700 mb-1">
                Registered Email Address
              </label>
              <input
                id="reset-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="iqac@college.edu"
                className="w-full px-4 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-sm focus:outline-none focus:border-[#423A8E]"
              />
            </div>

            <button
              type="submit"
              disabled={busy}
              className="w-full py-3 rounded-xl font-bold text-sm bg-[#423A8E] hover:bg-[#352e75] text-white disabled:opacity-50"
            >
              {busy ? "Issuing Token..." : "Send Reset Instructions"}
            </button>
          </form>
        )}

        {step === "reset" && (
          <form onSubmit={handleConfirmReset} className="space-y-4">
            <div>
              <label htmlFor="reset-token" className="block text-xs font-bold text-slate-700 mb-1">
                Reset Token
              </label>
              <input
                id="reset-token"
                type="text"
                required
                value={token}
                onChange={(e) => setToken(e.target.value)}
                placeholder="Paste reset token"
                className="w-full px-4 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-xs font-mono focus:outline-none focus:border-[#423A8E]"
              />
            </div>

            <div>
              <label htmlFor="new-password" className="block text-xs font-bold text-slate-700 mb-1">
                New Password (min 6 characters)
              </label>
              <input
                id="new-password"
                type="password"
                required
                minLength={6}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full px-4 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-sm focus:outline-none focus:border-[#423A8E]"
              />
            </div>

            <button
              type="submit"
              disabled={busy}
              className="w-full py-3 rounded-xl font-bold text-sm bg-[#198754] hover:bg-[#157347] text-white disabled:opacity-50"
            >
              {busy ? "Updating Password..." : "Confirm Password Reset"}
            </button>
          </form>
        )}

        {step === "done" && (
          <div className="p-4 rounded-2xl bg-[#198754]/10 border border-[#198754]/30 text-center space-y-3">
            <p className="text-sm font-bold text-[#198754]">Password Updated Successfully</p>
            <p className="text-xs text-slate-600">You can now sign in with your new password.</p>
            <Link
              href="/login"
              className="inline-block px-5 py-2.5 rounded-xl bg-[#423A8E] text-white text-xs font-bold"
            >
              Return to Sign In →
            </Link>
          </div>
        )}

        <div className="text-center text-xs text-slate-500 pt-2 border-t border-slate-100">
          <Link href="/login" className="text-[#423A8E] font-bold hover:underline">
            ← Back to Sign In
          </Link>
        </div>
      </div>
    </div>
  );
}
