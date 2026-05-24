import { useState, useEffect, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Copy, Check, RefreshCw, Link2, X, ShieldCheck, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { apiClient } from "@/services/api";
import { useAuth } from "@/context/AuthContext";

interface ConnectModalProps {
  open: boolean;
  onClose: () => void;
  onConnected: (chat: any) => void;
}

export function ConnectModal({ open, onClose, onConnected }: ConnectModalProps) {
  const { token } = useAuth();
  const [tab, setTab] = useState<"generate" | "enter">("generate");

  // generate tab state
  const [code, setCode] = useState<string | null>(null);
  const [expiresAt, setExpiresAt] = useState<number | null>(null);
  const [generating, setGenerating] = useState(false);
  const [copied, setCopied] = useState(false);
  const [timeLeft, setTimeLeft] = useState("");

  // enter tab state
  const [inputCode, setInputCode] = useState("");
  const [connecting, setConnecting] = useState(false);

  // Countdown timer
  useEffect(() => {
    if (!expiresAt) return;
    const id = setInterval(() => {
      const diff = Math.max(0, expiresAt - Date.now());
      if (diff === 0) { setCode(null); setExpiresAt(null); clearInterval(id); return; }
      const m = Math.floor(diff / 60000);
      const s = Math.floor((diff % 60000) / 1000);
      setTimeLeft(`${m}:${s.toString().padStart(2, "0")}`);
    }, 500);
    return () => clearInterval(id);
  }, [expiresAt]);

  // Reset on close
  useEffect(() => {
    if (!open) {
      setCode(null);
      setExpiresAt(null);
      setInputCode("");
      setTab("generate");
    }
  }, [open]);

  const generateCode = useCallback(async () => {
    if (!token) return;
    setGenerating(true);
    try {
      const data = await apiClient.post("/connections/generate-code", {}, token);
      setCode(data.code);
      setExpiresAt(new Date(data.expiresAt).getTime());
    } catch (err: any) {
      toast.error("Failed to generate code", { description: err.message });
    } finally {
      setGenerating(false);
    }
  }, [token]);

  const copyCode = () => {
    if (!code) return;
    navigator.clipboard.writeText(code).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };

  const handleConnect = async () => {
    const trimmed = inputCode.replace(/\s/g, "");
    if (!/^\d{6}$/.test(trimmed)) {
      toast.error("Enter a valid 6-digit code");
      return;
    }
    if (!token) return;
    setConnecting(true);
    try {
      const data = await apiClient.post("/connections/connect", { code: trimmed }, token);
      toast.success(data.alreadyConnected ? "Already connected — opening chat" : "Connected! Chat is ready");
      onConnected(data.chat);
      onClose();
    } catch (err: any) {
      toast.error("Connection failed", { description: err.message });
    } finally {
      setConnecting(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm"
            onClick={onClose}
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 20 }}
            transition={{ type: "spring", stiffness: 280, damping: 26 }}
            className="glass-strong fixed left-1/2 top-1/2 z-50 w-full max-w-sm -translate-x-1/2 -translate-y-1/2 overflow-hidden rounded-2xl border border-border shadow-soft"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-border px-5 py-4">
              <div className="flex items-center gap-2">
                <Link2 className="h-4 w-4 text-primary" />
                <span className="font-display font-semibold">Connect Securely</span>
              </div>
              <button onClick={onClose} className="focus-ring rounded-md p-1.5 text-muted-foreground hover:bg-secondary">
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Tabs */}
            <div className="flex border-b border-border">
              {(["generate", "enter"] as const).map((t) => (
                <button
                  key={t}
                  onClick={() => setTab(t)}
                  className={`flex-1 py-2.5 text-sm font-medium transition ${
                    tab === t
                      ? "border-b-2 border-primary text-primary"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {t === "generate" ? "Share my code" : "Enter a code"}
                </button>
              ))}
            </div>

            <div className="p-5">
              {tab === "generate" ? (
                <div className="space-y-4">
                  <p className="text-xs text-muted-foreground">
                    Generate a one-time 6-digit code and share it with someone you want to chat with. It expires in 10 minutes.
                  </p>
                  {code ? (
                    <>
                      <div className="flex items-center justify-center gap-1.5 rounded-2xl border border-primary/30 bg-primary/5 py-5">
                        {code.split("").map((digit, i) => (
                          <motion.span
                            key={i}
                            initial={{ opacity: 0, y: -8 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ delay: i * 0.05 }}
                            className="grid h-12 w-9 place-items-center rounded-xl bg-secondary/60 font-mono text-2xl font-bold text-primary ring-1 ring-primary/20"
                          >
                            {digit}
                          </motion.span>
                        ))}
                      </div>
                      <div className="flex items-center justify-between font-mono text-[10px] text-muted-foreground">
                        <span className="inline-flex items-center gap-1">
                          <ShieldCheck className="h-3 w-3 text-[var(--success)]" /> One-time · E2EE
                        </span>
                        <span>Expires in {timeLeft}</span>
                      </div>
                      <div className="flex gap-2">
                        <motion.button
                          whileTap={{ scale: 0.95 }}
                          onClick={copyCode}
                          className="focus-ring flex flex-1 items-center justify-center gap-2 rounded-xl border border-border bg-secondary/50 py-2.5 text-sm font-medium transition hover:bg-secondary"
                        >
                          {copied ? <Check className="h-4 w-4 text-[var(--success)]" /> : <Copy className="h-4 w-4" />}
                          {copied ? "Copied!" : "Copy code"}
                        </motion.button>
                        <button
                          onClick={generateCode}
                          disabled={generating}
                          title="Regenerate"
                          className="focus-ring flex items-center justify-center rounded-xl border border-border bg-secondary/50 px-3 transition hover:bg-secondary disabled:opacity-50"
                        >
                          <RefreshCw className={`h-4 w-4 ${generating ? "animate-spin" : ""}`} />
                        </button>
                      </div>
                    </>
                  ) : (
                    <motion.button
                      whileTap={{ scale: 0.97 }}
                      onClick={generateCode}
                      disabled={generating}
                      className="focus-ring flex w-full items-center justify-center gap-2 rounded-xl gradient-cyber py-3 font-semibold text-primary-foreground glow disabled:opacity-60"
                    >
                      {generating ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
                      {generating ? "Generating…" : "Generate code"}
                    </motion.button>
                  )}
                </div>
              ) : (
                <div className="space-y-4">
                  <p className="text-xs text-muted-foreground">
                    Enter the 6-digit code shared by the person you want to connect with.
                  </p>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={inputCode}
                    onChange={(e) => setInputCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                    onKeyDown={(e) => { if (e.key === "Enter") handleConnect(); }}
                    placeholder="000000"
                    className="w-full rounded-xl border border-border bg-input/40 px-4 py-3 text-center font-mono text-2xl tracking-[0.5em] outline-none transition placeholder:tracking-normal placeholder:text-muted-foreground/50 focus:border-primary/60 focus:glow"
                  />
                  <motion.button
                    whileTap={{ scale: 0.97 }}
                    onClick={handleConnect}
                    disabled={connecting || inputCode.length !== 6}
                    className="focus-ring flex w-full items-center justify-center gap-2 rounded-xl gradient-cyber py-3 font-semibold text-primary-foreground glow disabled:opacity-60"
                  >
                    {connecting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Link2 className="h-4 w-4" />}
                    {connecting ? "Connecting…" : "Connect"}
                  </motion.button>
                </div>
              )}
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
