import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router";
import { ArrowLeft, Eye, EyeOff, LockKeyhole, Mail, UserRound } from "lucide-react";
import AuraMark from "../components/AuraMark";
import { useAuth } from "./AuthContext";

type AuthMode = "login" | "signup";

export default function AuthPage({ mode }: { mode: AuthMode }) {
  const navigate = useNavigate();
  const { login, register } = useAuth();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const isSignup = mode === "signup";

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");

    if (isSignup && name.trim().length < 2) {
      setError("Please enter your name.");
      return;
    }

    if (password.length < (isSignup ? 10 : 1)) {
      setError(
        isSignup
          ? "Password must contain at least 10 characters."
          : "Please enter your password."
      );
      return;
    }

    setSubmitting(true);

    try {
      const user = isSignup
        ? await register(name.trim(), email.trim(), password)
        : await login(email.trim(), password);

      navigate(user.role === "ADMIN" ? "/admin" : "/", {
        replace: true,
      });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Something went wrong."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const fieldClass =
    "w-full rounded-xl border border-white/15 bg-white/[0.06] py-3.5 pl-11 pr-4 text-sm text-white outline-none transition placeholder:text-white/35 focus:border-[#d7b56d] focus:ring-1 focus:ring-[#d7b56d]";

  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[#100e0b] px-5 py-12 text-white">
      {/* Background decoration */}
      <div className="pointer-events-none absolute -left-40 -top-40 h-96 w-96 rounded-full bg-[#b58b42]/10 blur-[100px]" />
      <div className="pointer-events-none absolute -bottom-40 -right-40 h-96 w-96 rounded-full bg-[#b58b42]/10 blur-[100px]" />

      <Link
        to="/"
        className="absolute left-6 top-6 inline-flex items-center gap-2 text-sm text-white/60 transition hover:text-[#e2c17e]"
      >
        <ArrowLeft size={17} />
        Back to AURA
      </Link>

      <section className="relative w-full max-w-md rounded-3xl border border-white/10 bg-[#1b1813]/90 p-7 shadow-2xl backdrop-blur-xl sm:p-10">
        <div className="mb-8 flex flex-col items-center text-center">
          <AuraMark className="mb-3 h-12 w-12 text-[#d7b56d]" />

          <h1 className="font-display text-3xl font-extrabold tracking-[0.18em] text-[#f4e8cc]">
            AURA
          </h1>

          <p className="mt-2 text-xs uppercase tracking-[0.28em] text-[#d7b56d]/75">
            Experience beyond booking
          </p>
        </div>

        <div className="mb-7 text-center">
          <h2 className="text-2xl font-semibold">
            {isSignup ? "Create your account" : "Welcome back"}
          </h2>

          <p className="mt-2 text-sm text-white/50">
            {isSignup
              ? "Join AURA and explore a new way to experience."
              : "Sign in to continue your AURA journey."}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">
          {isSignup && (
            <div>
              <label className="mb-2 block text-sm text-white/75">
                Full name
              </label>

              <div className="relative">
                <UserRound
                  size={18}
                  className="absolute left-4 top-1/2 -translate-y-1/2 text-white/40"
                />
                <input
                  type="text"
                  autoComplete="name"
                  placeholder="Enter your full name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className={fieldClass}
                  required
                />
              </div>
            </div>
          )}

          <div>
            <label className="mb-2 block text-sm text-white/75">
              Email address
            </label>

            <div className="relative">
              <Mail
                size={18}
                className="absolute left-4 top-1/2 -translate-y-1/2 text-white/40"
              />
              <input
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className={fieldClass}
                required
              />
            </div>
          </div>

          <div>
            <label className="mb-2 block text-sm text-white/75">
              Password
            </label>

            <div className="relative">
              <LockKeyhole
                size={18}
                className="absolute left-4 top-1/2 -translate-y-1/2 text-white/40"
              />
              <input
                type={showPassword ? "text" : "password"}
                autoComplete={isSignup ? "new-password" : "current-password"}
                placeholder={
                  isSignup ? "At least 10 characters" : "Enter your password"
                }
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className={fieldClass}
                required
                minLength={isSignup ? 10 : undefined}
              />

              <button
                type="button"
                onClick={() => setShowPassword((value) => !value)}
                className="absolute right-4 top-1/2 -translate-y-1/2 text-white/45 hover:text-white"
                aria-label={showPassword ? "Hide password" : "Show password"}
              >
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </div>

          {error && (
            <p
              role="alert"
              className="rounded-xl border border-red-400/20 bg-red-400/10 px-4 py-3 text-sm text-red-300"
            >
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-xl bg-[#d7b56d] py-3.5 font-semibold text-[#17130d] transition hover:bg-[#e7ca8c] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting
              ? "Please wait..."
              : isSignup
                ? "Create account"
                : "Sign in"}
          </button>
        </form>

        <p className="mt-7 text-center text-sm text-white/55">
          {isSignup ? "Already have an account?" : "New to AURA?"}{" "}
          <Link
            to={isSignup ? "/login" : "/signup"}
            className="font-semibold text-[#e2c17e] hover:underline"
          >
            {isSignup ? "Sign in" : "Create account"}
          </Link>
        </p>
      </section>
    </main>
  );
}
