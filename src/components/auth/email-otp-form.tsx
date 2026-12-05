"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, CheckCircle2, Mail, ShieldCheck } from "lucide-react";
import { getSafeRedirectPath } from "@/lib/auth-redirect";

const RESEND_COOLDOWN_SECONDS = 30;

export function EmailOtpForm({ mode = "login" }: { mode?: "login" | "register" }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [step, setStep] = useState<"email" | "code">("email");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [referralCode, setReferralCode] = useState("");
  const [destination, setDestination] = useState("/workspace");
  const [hasNext, setHasNext] = useState(false);
  const [resendIn, setResendIn] = useState(0);
  const registering = mode === "register";

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const referral = params.get("ref")?.trim().toUpperCase() || "";
    const requestedDestination = params.get("next");
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initialize redirect and referral context from the auth URL.
    if (referral) setReferralCode(referral);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initialize the optional post-auth destination from the URL.
    if (requestedDestination) {
      setDestination(getSafeRedirectPath(requestedDestination));
      setHasNext(true);
    }
    let active = true;
    fetch("/api/auth/me", { cache: "no-store" })
      .then(response => {
        if (active && response.ok) router.replace(requestedDestination ? getSafeRedirectPath(requestedDestination) : "/workspace");
      })
      .catch(() => undefined);
    return () => { active = false; };
  }, [router]);

  useEffect(() => {
    if (resendIn <= 0) return;
    const timer = window.setTimeout(() => setResendIn(value => Math.max(0, value - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [resendIn]);

  async function requestCode(targetEmail: string) {
    const response = await fetch("/api/auth/request-otp", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: targetEmail,
        purpose: registering ? "register" : "login",
        ...(registering && referralCode ? { referralCode } : {}),
      }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || "Unable to send a verification code. Please try again.");
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const normalizedEmail = email.trim().toLowerCase();
      setEmail(normalizedEmail);
      if (step === "email") {
        await requestCode(normalizedEmail);
        setStep("code");
        setCode("");
        setResendIn(RESEND_COOLDOWN_SECONDS);
        setMessage("If this email is eligible, a six-digit code has been sent. Check your inbox and spam folder.");
      } else {
        const response = await fetch("/api/auth/verify-otp", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: normalizedEmail, code }),
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.error || "Unable to verify the code. Please request another one.");
        router.replace(registering && referralCode ? "/workspace/new?ref=" + encodeURIComponent(referralCode) : destination);
        router.refresh();
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function resendCode() {
    if (busy || resendIn > 0) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await requestCode(email.trim().toLowerCase());
      setCode("");
      setResendIn(RESEND_COOLDOWN_SECONDS);
      setMessage("A new code has been requested. The previous code can no longer be used.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to resend the code. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return <main className="roam-auth-page">
    <section className="roam-auth-card">
      <Link href="/" className="roam-auth-brand"><span className="roam-brand-mark">R</span> ROAM</Link>
      <div className="roam-auth-eyebrow"><ShieldCheck size={14}/> SECURE, PASSWORDLESS ACCESS</div>
      <h1>{step === "email" ? (registering ? "Create your ROAM account" : "Welcome back") : "Verify your email"}</h1>
      <p className="roam-auth-description">{step === "email"
        ? (registering ? "Start managing your rental business with a secure email account. No password or credit card required." : "Sign in to your rental workspace using a one-time verification code.")
        : "Enter the six-digit code sent to your email. It expires in five minutes."}</p>
      {registering && referralCode && <p className="roam-auth-message" role="status"><CheckCircle2 size={16}/>Referral code {referralCode} applied. Create your workspace after verifying your email.</p>}
      <form onSubmit={submit} className="roam-auth-form">
        <label>Email address<div className="roam-auth-input-wrap"><Mail size={17}/><input type="email" required maxLength={254} autoComplete="email" value={email} onChange={event => setEmail(event.target.value)} disabled={step === "code"} placeholder="you@business.com"/></div></label>
        {step === "code" && <label>Six-digit verification code<input className="roam-otp-input" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required value={code} onChange={event => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))} placeholder="000000"/></label>}
        {message && <p className="roam-auth-message" role="status"><CheckCircle2 size={16}/>{message}</p>}
        {error && <p className="roam-auth-error" role="alert">{error}</p>}
        <button className="roam-primary-btn roam-auth-submit" disabled={busy}>{busy ? "Please wait…" : step === "email" ? (registering ? "Create account" : "Email me a sign-in code") : "Verify and continue"}<ArrowRight size={16}/></button>
      </form>
      {step === "code" && <div className="roam-auth-code-actions">
        <button className="roam-auth-back" type="button" onClick={() => { setStep("email"); setCode(""); setMessage(""); setError(""); setResendIn(0); }}><ArrowLeft size={14}/> Use a different email</button>
        <button className="roam-auth-back" type="button" onClick={() => void resendCode()} disabled={busy || resendIn > 0}>{resendIn > 0 ? `Resend code in ${resendIn}s` : "Resend code"}</button>
      </div>}
      <div className="roam-auth-switch">{registering ? "Already have an account?" : "New to ROAM?"} <Link href={(registering ? "/login" : "/register") + (hasNext ? "?next=" + encodeURIComponent(destination) : "")}>{registering ? "Sign in" : "Create a free account"}</Link></div>
      <Link href="/" className="roam-auth-home">Back to ROAM home</Link>
    </section>
  </main>;
}
