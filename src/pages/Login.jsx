import { useState } from "react";
import { Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { AlertCircle, Loader2, Lock, Mail } from "lucide-react";
import Logo from "../components/common/Logo.jsx";
import Button from "../components/common/Button.jsx";
import Input from "../components/common/Input.jsx";
import { useAuth } from "../hooks/useAuth.js";

/** Only allow returning to a page inside this app (blocks "//evil.com" style redirects). */
function safeNextPath(value) {
  return value && value.startsWith("/") && !value.startsWith("//") && !value.startsWith("/login") ? value : "/";
}

export default function Login() {
  const { status, user, signIn } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const next = safeNextPath(searchParams.get("next"));

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  if (status === "loading") {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-slate-50" role="status">
        <Loader2 className="h-8 w-8 animate-spin text-brand-500" aria-hidden="true" />
      </div>
    );
  }

  // Already signed in (e.g. opened /login in a new tab) → straight in.
  if (user) return <Navigate to={next} replace />;

  async function handleSubmit(event) {
    event.preventDefault();
    if (submitting) return;
    if (!email.trim() || !password) {
      setError("Enter your email and password.");
      return;
    }

    setError(null);
    setSubmitting(true);
    try {
      await signIn(email.trim(), password);
      navigate(next, { replace: true });
    } catch (err) {
      setError(err.message || "Couldn't sign in. Please try again.");
      setSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-dvh items-center justify-center bg-slate-50 px-4 py-12">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex justify-center">
          <Logo />
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
          <h1 className="text-xl font-semibold tracking-tight text-slate-900">Sign in</h1>
          <p className="mt-1 text-sm text-slate-500">Use your Reelo admin account.</p>

          <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
            <Input
              label="Work email"
              type="email"
              icon={Mail}
              autoComplete="email"
              placeholder="you@reelo.io"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              autoFocus
            />
            <Input
              label="Password"
              type="password"
              icon={Lock}
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />

            {error && (
              <p role="alert" className="flex items-start gap-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                {error}
              </p>
            )}

            <Button type="submit" className="w-full" loading={submitting}>
              {submitting ? "Signing in…" : "Sign in"}
            </Button>
          </form>
        </div>

        <p className="mt-6 text-center text-xs text-slate-400">
          Need access? Ask an existing Reelo Forms admin to add you.
        </p>
      </div>
    </div>
  );
}