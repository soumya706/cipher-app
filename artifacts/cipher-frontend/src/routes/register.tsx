import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { motion } from "framer-motion";
import { Eye, EyeOff, Lock, Mail, User as UserIcon, ShieldCheck } from "lucide-react";
import { useMemo, useState } from "react";
import { z } from "zod";
import { toast } from "sonner";
import { useAuth } from "@/context/AuthContext";
import { AuthShell } from "@/layouts/AuthShell";
import { passwordStrength } from "@/utils/crypto";
import { GoogleButton } from "@/components/GoogleButton";

export const Route = createFileRoute("/register")({
  component: Register,
});

const schema = z.object({
  username: z
    .string()
    .min(3, "Min 3 characters")
    .max(30, "Max 30 characters")
    .regex(/^[a-z0-9_]+$/, "Only lowercase letters, numbers, and underscores"),
  email: z.string().email("Invalid email"),
  password: z
    .string()
    .min(8, "Min 8 characters")
    .max(128)
    .regex(/[A-Z]/, "Must contain at least one uppercase letter")
    .regex(/[0-9]/, "Must contain at least one number")
    .regex(/[^A-Za-z0-9]/, "Must contain at least one special character"),
  confirm: z.string(),
}).refine((d) => d.password === d.confirm, { path: ["confirm"], message: "Passwords don't match" });

function Register() {
  const { register, registerWithGoogle } = useAuth();
  const nav = useNavigate();
  const [show, setShow] = useState(false);
  const [loading, setLoading] = useState(false);
  const [form, setForm] = useState({ username: "", email: "", password: "", confirm: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const strength = useMemo(() => passwordStrength(form.password), [form.password]);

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
      await register(form.username, form.email, form.password);
      toast.success("Identity created. Keys generated locally.");
      nav({ to: "/chat" });
    } catch (err: any) {
      toast.error(err?.message ?? "Registration failed");
    } finally {
      setLoading(false);
    }
  };

  const strengthColors = ["bg-destructive", "bg-destructive", "bg-[var(--warning)]", "bg-[var(--warning)]", "bg-[var(--success)]", "bg-[var(--success)]"];

  return (
    <AuthShell title="Create your identity" subtitle="A new keypair will be generated on this device.">
      <div className="mb-4 space-y-3">
        <GoogleButton
          label="Sign up with Google"
          loading={loading}
          disabled
          onClick={() => {}}
        />
        <div className="flex items-center gap-3 text-[10px] uppercase tracking-wider text-muted-foreground">
          <div className="h-px flex-1 bg-border" /> or with email <div className="h-px flex-1 bg-border" />
        </div>
      </div>
      <form onSubmit={submit} className="space-y-4">
        <Field label="Username" icon={UserIcon} error={errors.username} hint="Lowercase letters, numbers, underscores only">
          <input value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value.toLowerCase() })}
            placeholder="ghostwriter" className="w-full bg-transparent outline-none placeholder:text-muted-foreground" />
        </Field>
        <Field label="Email" icon={Mail} error={errors.email}>
          <input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })}
            placeholder="you@cipher.io" className="w-full bg-transparent outline-none placeholder:text-muted-foreground" />
        </Field>
        <Field label="Password" icon={Lock} error={errors.password}>
          <input type={show ? "text" : "password"} value={form.password}
            onChange={(e) => setForm({ ...form, password: e.target.value })}
            placeholder="••••••••••••" className="w-full bg-transparent outline-none placeholder:text-muted-foreground" />
          <button type="button" onClick={() => setShow(!show)} className="text-muted-foreground hover:text-foreground">
            {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
        </Field>

        {form.password && (
          <div>
            <div className="flex h-1.5 gap-1">
              {[0, 1, 2, 3, 4].map((i) => (
                <div key={i} className={`h-full flex-1 rounded-full transition ${i < strength.score ? strengthColors[strength.score] : "bg-muted"}`} />
              ))}
            </div>
            <p className="mt-1 font-mono text-xs text-muted-foreground">Strength: {strength.label}</p>
          </div>
        )}

        <Field label="Confirm password" icon={Lock} error={errors.confirm}>
          <input type={show ? "text" : "password"} value={form.confirm}
            onChange={(e) => setForm({ ...form, confirm: e.target.value })}
            placeholder="••••••••••••" className="w-full bg-transparent outline-none placeholder:text-muted-foreground" />
        </Field>

        <motion.button whileTap={{ scale: 0.98 }} disabled={loading}
          className="w-full rounded-lg gradient-cyber px-4 py-3 font-medium text-primary-foreground glow disabled:opacity-60">
          {loading ? "Generating keys…" : "Create account"}
        </motion.button>

        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1.5"><ShieldCheck className="h-3.5 w-3.5 text-[var(--success)]" /> Keys never leave device</span>
          <Link to="/login" className="hover:text-foreground">Sign in</Link>
        </div>
      </form>
    </AuthShell>
  );
}

function Field({ label, icon: Icon, error, hint, children }: { label: string; icon: any; error?: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-muted-foreground">{label}</span>
      <div className={`flex items-center gap-2 rounded-lg border bg-input/40 px-3 py-2.5 transition focus-within:border-primary focus-within:glow ${error ? "border-destructive" : "border-border"}`}>
        <Icon className="h-4 w-4 text-muted-foreground" />
        {children}
      </div>
      {error ? <p className="mt-1 text-xs text-destructive">{error}</p> : hint ? <p className="mt-1 text-xs text-muted-foreground">{hint}</p> : null}
    </label>
  );
}
