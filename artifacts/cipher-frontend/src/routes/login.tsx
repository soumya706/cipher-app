import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { motion } from "framer-motion";
import { Eye, EyeOff, Lock, Mail, ShieldCheck } from "lucide-react";
import { useState } from "react";
import { z } from "zod";
import { toast } from "sonner";
import { useAuth } from "@/context/AuthContext";
import { AuthShell } from "@/layouts/AuthShell";
import { GoogleButton } from "@/components/GoogleButton";

export const Route = createFileRoute("/login")({
  component: Login,
});

const schema = z.object({
  email: z.string().min(1, "Enter your username or email"),
  password: z.string().min(1, "Enter your password"),
});

function Login() {
  const { login, loginWithGoogle } = useAuth();
  const navigate = useNavigate();
  const [show, setShow] = useState(false);
  const [loading, setLoading] = useState(false);
  const [form, setForm] = useState({ email: "", password: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const r = schema.safeParse(form);
    if (!r.success) {
      const errs: Record<string, string> = {};
      r.error.issues.forEach((i) => (errs[i.path[0] as string] = i.message));
      setErrors(errs);
      return;
    }
    setErrors({});
    setLoading(true);
    try {
      await login(form.email, form.password);
      toast.success("Secure session established");
      navigate({ to: "/chat" });
    } catch (err: any) {
      toast.error(err?.message ?? "Authentication failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell title="Welcome back" subtitle="Decrypt your inbox.">
      <div className="space-y-4">
        <GoogleButton
          loading={loading}
          onClick={() => {
            window.location.href = "https://localhost:5000/api/auth/google";
          }}
        />
        <div className="flex items-center gap-3 text-[10px] uppercase tracking-wider text-muted-foreground">
          <div className="h-px flex-1 bg-border" /> or with credentials <div className="h-px flex-1 bg-border" />
        </div>
      </div>
      <form onSubmit={submit} className="mt-4 space-y-5">
        <Field label="Username or Email" icon={Mail} error={errors.email}>
          <input
            type="text" autoComplete="username"
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
            placeholder="yourname or operator@cipher.io"
            className="w-full bg-transparent outline-none placeholder:text-muted-foreground"
          />
        </Field>
        <Field label="Password" icon={Lock} error={errors.password}>
          <input
            type={show ? "text" : "password"} autoComplete="current-password"
            value={form.password}
            onChange={(e) => setForm({ ...form, password: e.target.value })}
            placeholder="••••••••••••"
            className="w-full bg-transparent outline-none placeholder:text-muted-foreground"
          />
          <button type="button" onClick={() => setShow(!show)} className="text-muted-foreground hover:text-foreground">
            {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
        </Field>

        <motion.button
          whileTap={{ scale: 0.98 }}
          disabled={loading}
          className="w-full rounded-lg gradient-cyber px-4 py-3 font-medium text-primary-foreground glow disabled:opacity-60"
        >
          {loading ? "Establishing secure channel…" : "Sign in"}
        </motion.button>

        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1.5"><ShieldCheck className="h-3.5 w-3.5 text-[var(--success)]" /> TLS 1.3 secured</span>
          <Link to="/register" className="hover:text-foreground">Need an account?</Link>
        </div>
      </form>
    </AuthShell>
  );
}

function Field({
  label, icon: Icon, error, children,
}: { label: string; icon: any; error?: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-muted-foreground">{label}</span>
      <div className={`flex items-center gap-2 rounded-lg border bg-input/40 px-3 py-2.5 transition focus-within:border-primary focus-within:glow ${error ? "border-destructive" : "border-border"}`}>
        <Icon className="h-4 w-4 text-muted-foreground" />
        {children}
      </div>
      {error && <p className="mt-1 text-xs text-destructive">{error}</p>}
    </label>
  );
}
