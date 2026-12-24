"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { signIn } from "next-auth/react";
import {
  ArrowLeft,
  Eye,
  EyeOff,
  ShieldCheck,
  LoaderCircle,
} from "lucide-react";
import api from "@/lib/axios";
import { clearDeskCache } from "@/lib/desk";

export function AuthFlow({ mode }: { mode: string }) {
  const router = useRouter();
  const [email, setEmail] = useState(""),
    [password, setPassword] = useState(""),
    [confirmation, setConfirmation] = useState(""),
    [otp, setOtp] = useState(""),
    [mfaCode, setMfaCode] = useState("");
  const [visible, setVisible] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [notice, setNotice] = useState("");
  // The sign-in screens drop the previous account's cached answers.
  useEffect(() => clearDeskCache(), []);
  const login = mode === "login",
    forgot = mode === "forgot-password",
    verify = mode === "verify-otp";
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      if (login) {
        const result = await signIn("credentials", {
          email,
          password,
          mfaCode,
          redirect: false,
        });
        if (result?.error) {
          const messages: Record<string, string> = {
            role_not_allowed:
              "Your account has no active Front Desk membership. Contact your business owner.",
            second_factor_required: "Enter a fresh authenticator code.",
            account_blocked:
              "This account is blocked. Contact your administrator.",
            auth_service_unavailable:
              "The authentication service is unavailable. Please try again.",
          };
          throw new Error(
            messages[result.code || ""] ||
              "Unable to sign in. Check your credentials and account access.",
          );
        }
        router.push("/");
        router.refresh();
      } else if (forgot) {
        try {
          await api.post("/auth/forget-password", { email });
        } catch (err) {
          if (
            (err as { response?: { status: number } }).response?.status !== 404
          )
            throw err;
        }
        setNotice(
          "If this address is eligible, a recovery code has been sent. Continue to verify your code.",
        );
      } else if (verify) {
        await api.post("/auth/verify-reset-otp", { email, otp });
        setNotice(
          "Code verified. Continue to reset your password with this email and code.",
        );
      } else {
        if (password !== confirmation) throw new Error("Passwords must match.");
        await api.post("/auth/reset-password", {
          email,
          otp,
          password,
          confirmPassword: confirmation,
        });
        setNotice(
          "Your password has been reset. Sign in with your new password.",
        );
      }
    } catch (err) {
      const e = err as {
        response?: { data?: { message?: string } };
        message?: string;
      };
      setError(
        e.response?.data?.message ||
          e.message ||
          "Something went wrong. Please try again.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="auth-page">
      <div className="auth-brand">
        <span className="brand-mark">N</span>
        <span>N O V Y A</span>
      </div>
      <section className="auth-card">
        <h1>
          {login
            ? "Welcome back"
            : forgot
              ? "Forgot password?"
              : verify
                ? "Verify your code"
                : "Set a new password"}
        </h1>
        <p>
          {login
            ? "Sign in to the shared Front Desk workspace."
            : forgot
              ? "Enter your work email to recover your account."
              : verify
                ? "Enter the recovery code sent to your work email."
                : "Choose a strong password for your account."}
        </p>
        <form onSubmit={submit}>
          <label>
            Work email
            <input
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="laura.stein@yourbusiness.de"
            />
          </label>
          {!login && !forgot && (
            <label>
              Recovery code
              <input
                required
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="[0-9]{4,8}"
                value={otp}
                onChange={(e) => setOtp(e.target.value)}
                placeholder="Enter your code"
              />
            </label>
          )}
          {!forgot && !verify && (
            <>
              <label className="password-label">
                Password
                {login && <Link href="/forgot-password">Forgot password?</Link>}
                <div className="password-input">
                  <input
                    required
                    minLength={login ? 1 : 8}
                    type={visible ? "text" : "password"}
                    autoComplete={login ? "current-password" : "new-password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                  <button
                    type="button"
                    aria-label={visible ? "Hide password" : "Show password"}
                    onClick={() => setVisible(!visible)}
                  >
                    {visible ? <EyeOff size={15} /> : <Eye size={15} />}
                  </button>
                </div>
              </label>
              {!login && (
                <label>
                  Confirm password
                  <input
                    required
                    type="password"
                    minLength={8}
                    autoComplete="new-password"
                    value={confirmation}
                    onChange={(e) => setConfirmation(e.target.value)}
                  />
                </label>
              )}
            </>
          )}
          {login && (
            <label>
              Authenticator code <span className="muted">(if enabled)</span>
              <input
                inputMode="numeric"
                autoComplete="one-time-code"
                value={mfaCode}
                onChange={(e) => setMfaCode(e.target.value)}
                placeholder="6-digit code"
              />
            </label>
          )}
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          {notice && (
            <p className="success" role="status">
              {notice}
            </p>
          )}
          <button className="primary full" disabled={busy}>
            {busy && <LoaderCircle size={14} className="spin" />}
            {login
              ? "Sign in"
              : forgot
                ? "Send recovery code"
                : verify
                  ? "Verify code"
                  : "Reset password"}
          </button>
        </form>
        {notice && (
          <Link
            className="next-link"
            href={
              forgot ? "/verify-otp" : verify ? "/reset-password" : "/login"
            }
          >
            {forgot
              ? "Verify recovery code"
              : verify
                ? "Set new password"
                : "Back to sign in"}{" "}
            →
          </Link>
        )}
        <div className="auth-help">
          {login ? (
            <>
              <span>Need help signing in?</span>
              <a href="mailto:support@novya.ai">Contact workspace admin</a>
            </>
          ) : (
            <Link href="/login">
              <ArrowLeft size={13} /> Back to sign in
            </Link>
          )}
        </div>
        <small>Use your own account — every action remains attributable.</small>
      </section>
      <footer>
        <ShieldCheck size={13} /> NOVYA · Shared Front Desk access
      </footer>
    </main>
  );
}
