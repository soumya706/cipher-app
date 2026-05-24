import { createFileRoute, Link, Navigate, useNavigate } from "@tanstack/react-router";
import { motion } from "framer-motion";
import { ArrowLeft, Camera, Lock, Mail, ShieldCheck, Trash2, User as UserIcon, Upload, KeyRound } from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { useAuth } from "@/context/AuthContext";

export const Route = createFileRoute("/settings")({
  component: Settings,
});

const MAX_AVATAR = 1024 * 1024 * 4;
const ALLOWED = ["image/jpeg", "image/png", "image/webp"];

function Settings() {
  const { user, isAuthenticated, updateProfile, changePassword, logout } = useAuth();
  const nav = useNavigate();
  if (!isAuthenticated || !user) return <Navigate to="/login" />;

  const [displayName, setDisplayName] = useState(user.displayName ?? user.username);
  const [username, setUsername] = useState(user.username);
  const [email, setEmail] = useState(user.email);
  const [bio, setBio] = useState(user.bio ?? "");
  const [avatar, setAvatar] = useState<string | undefined>(user.avatar);
  const [savingProfile, setSavingProfile] = useState(false);

  const [pwCur, setPwCur] = useState("");
  const [pwNew, setPwNew] = useState("");
  const [pwConfirm, setPwConfirm] = useState("");
  const [savingPw, setSavingPw] = useState(false);

  const fileRef = useRef<HTMLInputElement>(null);
  const [dragOver, setDragOver] = useState(false);

  const handleFile = async (file: File) => {
    if (!ALLOWED.includes(file.type)) return toast.error("Use JPG, PNG or WEBP.");
    if (file.size > MAX_AVATAR) return toast.error("Max 4MB.");
    const dataUrl = await compressImage(file, 320);
    setAvatar(dataUrl);
    toast.success("Preview ready", { description: "Click 'Save profile' to apply." });
  };

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (username.trim().length < 3) return toast.error("Username too short.");
    if (!/^\S+@\S+\.\S+$/.test(email)) return toast.error("Invalid email.");
    setSavingProfile(true);
    try {
      await updateProfile({ displayName: displayName.trim(), username: username.trim(), email: email.trim(), bio, avatar });
      toast.success("Profile updated", { description: "Encrypted profile metadata stored." });
    } catch (err: any) {
      toast.error(err?.message ?? "Failed to update profile");
    } finally {
      setSavingProfile(false);
    }
  };

  const savePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pwNew.length < 8) return toast.error("New password must be 8+ chars.");
    if (pwNew !== pwConfirm) return toast.error("Passwords don't match.");
    setSavingPw(true);
    try {
      await changePassword(pwCur, pwNew);
      toast.success("Password rotated", { description: "All other sessions signed out." });
      nav({ to: "/login" });
    } catch (err: any) {
      toast.error(err?.message ?? "Failed to change password");
    } finally {
      setSavingPw(false);
      setPwCur(""); setPwNew(""); setPwConfirm("");
    }
  };

  return (
    <div className="min-h-screen grid-bg">
      <header className="glass sticky top-0 z-30 border-b border-border px-4 py-3 md:px-6">
        <div className="mx-auto flex max-w-5xl items-center justify-between">
          <Link to="/chat" className="flex items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-secondary">
            <ArrowLeft className="h-4 w-4" /> Back to chat
          </Link>
          <div className="font-mono text-xs text-muted-foreground">
            session · <span className="text-[var(--success)]">SECURE</span>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-10 md:px-6">
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="mb-8">
          <h1 className="font-display text-3xl font-bold">Account &amp; Profile</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Manage your identity, security keys, and how you appear to your encrypted contacts.
          </p>
        </motion.div>

        <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
          <motion.form
            onSubmit={saveProfile}
            initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
            className="glass-strong space-y-5 rounded-2xl p-6"
          >
            <SectionHeader icon={UserIcon} title="Profile" hint="Visible to your encrypted contacts" />

            <div
              className={`flex flex-col items-center gap-4 rounded-2xl border border-dashed border-border bg-input/20 p-6 transition sm:flex-row ${dragOver ? "border-primary bg-primary/10" : ""}`}
              onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
              onDragLeave={() => setDragOver(false)}
              onDrop={(e) => { e.preventDefault(); setDragOver(false); const f = e.dataTransfer.files?.[0]; if (f) handleFile(f); }}
            >
              <div className="relative">
                {avatar ? (
                  <img src={avatar} alt="Avatar preview" className="h-20 w-20 rounded-2xl object-cover ring-1 ring-white/10" />
                ) : (
                  <div className="grid h-20 w-20 place-items-center rounded-2xl gradient-cyber font-mono text-xl font-bold text-primary-foreground">
                    {(displayName || username)[0]?.toUpperCase()}
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="absolute -bottom-1.5 -right-1.5 grid h-7 w-7 place-items-center rounded-full bg-primary text-primary-foreground shadow-soft ring-2 ring-background"
                  aria-label="Change avatar"
                >
                  <Camera className="h-3.5 w-3.5" />
                </button>
              </div>
              <div className="flex-1">
                <div className="font-semibold">Profile picture</div>
                <p className="text-xs text-muted-foreground">JPG, PNG or WEBP · up to 4MB · auto-compressed before upload.</p>
                <div className="mt-3 flex gap-2">
                  <button type="button" onClick={() => fileRef.current?.click()} className="inline-flex items-center gap-1.5 rounded-md border border-border bg-input/40 px-2.5 py-1.5 text-xs hover:border-primary/40">
                    <Upload className="h-3.5 w-3.5" /> Upload
                  </button>
                  {avatar && (
                    <button type="button" onClick={() => setAvatar(undefined)} className="inline-flex items-center gap-1.5 rounded-md border border-border px-2.5 py-1.5 text-xs text-destructive hover:bg-destructive/15">
                      <Trash2 className="h-3.5 w-3.5" /> Remove
                    </button>
                  )}
                </div>
              </div>
              <input ref={fileRef} type="file" accept={ALLOWED.join(",")} hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) handleFile(f); }} />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Display name" icon={UserIcon}>
                <input value={displayName} onChange={(e) => setDisplayName(e.target.value)} className="w-full bg-transparent outline-none" />
              </Field>
              <Field label="Username" icon={UserIcon}>
                <input value={username} onChange={(e) => setUsername(e.target.value)} className="w-full bg-transparent outline-none" />
              </Field>
              <Field label="Email" icon={Mail}>
                <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="w-full bg-transparent outline-none" />
              </Field>
              <Field label="Bio" icon={ShieldCheck}>
                <input value={bio} onChange={(e) => setBio(e.target.value)} placeholder="Optional" className="w-full bg-transparent outline-none placeholder:text-muted-foreground" />
              </Field>
            </div>

            <motion.button whileTap={{ scale: 0.98 }} disabled={savingProfile}
              className="w-full rounded-lg gradient-cyber px-4 py-2.5 font-medium text-primary-foreground glow disabled:opacity-60">
              {savingProfile ? "Saving…" : "Save profile"}
            </motion.button>
          </motion.form>

          <div className="space-y-6">
            <motion.form
              onSubmit={savePassword}
              initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
              className="glass-strong space-y-4 rounded-2xl p-6"
            >
              <SectionHeader icon={KeyRound} title="Password" hint="Rotate to invalidate other sessions" />
              {user.provider === "google" ? (
                <p className="rounded-lg border border-border bg-input/30 p-3 text-xs text-muted-foreground">
                  This account signs in with Google. Manage your password in Google account settings.
                </p>
              ) : (
                <>
                  <Field label="Current password" icon={Lock}>
                    <input type="password" value={pwCur} onChange={(e) => setPwCur(e.target.value)} className="w-full bg-transparent outline-none" />
                  </Field>
                  <Field label="New password" icon={Lock}>
                    <input type="password" value={pwNew} onChange={(e) => setPwNew(e.target.value)} className="w-full bg-transparent outline-none" />
                  </Field>
                  <Field label="Confirm new password" icon={Lock}>
                    <input type="password" value={pwConfirm} onChange={(e) => setPwConfirm(e.target.value)} className="w-full bg-transparent outline-none" />
                  </Field>
                  <button disabled={savingPw} className="w-full rounded-lg border border-border bg-input/40 px-4 py-2.5 text-sm font-medium hover:border-primary/40 disabled:opacity-60">
                    {savingPw ? "Updating…" : "Update password"}
                  </button>
                </>
              )}
            </motion.form>

            <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="glass-strong rounded-2xl p-6">
              <SectionHeader icon={ShieldCheck} title="Account" hint="Read-only metadata" />
              <dl className="mt-3 space-y-2 font-mono text-xs">
                <Row label="ID" value={user.id} />
                <Row label="Provider" value={user.provider ?? "password"} />
                <Row label="Created" value={user.createdAt ? new Date(user.createdAt).toLocaleString() : "—"} />
              </dl>
              <button
                onClick={() => { logout(); nav({ to: "/login" }); }}
                className="mt-5 w-full rounded-lg border border-destructive/40 px-4 py-2.5 text-sm font-medium text-destructive transition hover:bg-destructive/15"
              >
                Sign out of all sessions
              </button>
            </motion.div>
          </div>
        </div>
      </main>
    </div>
  );
}

function SectionHeader({ icon: Icon, title, hint }: { icon: any; title: string; hint?: string }) {
  return (
    <div className="flex items-center justify-between">
      <div className="flex items-center gap-2">
        <div className="grid h-8 w-8 place-items-center rounded-lg bg-primary/15 text-primary">
          <Icon className="h-4 w-4" />
        </div>
        <h2 className="font-display text-lg font-semibold">{title}</h2>
      </div>
      {hint && <span className="hidden text-xs text-muted-foreground sm:inline">{hint}</span>}
    </div>
  );
}

function Field({ label, icon: Icon, children }: { label: string; icon: any; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-muted-foreground">{label}</span>
      <div className="flex items-center gap-2 rounded-lg border border-border bg-input/40 px-3 py-2.5 transition focus-within:border-primary focus-within:glow">
        <Icon className="h-4 w-4 text-muted-foreground" />
        {children}
      </div>
    </label>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between rounded-md border border-border bg-secondary/30 px-2.5 py-1.5">
      <span className="text-muted-foreground">{label}</span>
      <span className="truncate">{value}</span>
    </div>
  );
}

async function compressImage(file: File, max = 320): Promise<string> {
  const dataUrl = await new Promise<string>((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(r.result as string);
    r.onerror = rej;
    r.readAsDataURL(file);
  });
  const img = await new Promise<HTMLImageElement>((res, rej) => {
    const i = new Image();
    i.onload = () => res(i); i.onerror = rej; i.src = dataUrl;
  });
  const scale = Math.min(1, max / Math.max(img.width, img.height));
  const w = Math.round(img.width * scale);
  const h = Math.round(img.height * scale);
  const canvas = document.createElement("canvas");
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext("2d")!;
  ctx.drawImage(img, 0, 0, w, h);
  return canvas.toDataURL("image/jpeg", 0.85);
}
