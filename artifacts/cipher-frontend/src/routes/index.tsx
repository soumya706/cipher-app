import { createFileRoute, Link, Navigate } from "@tanstack/react-router";
import { motion } from "framer-motion";
import { Lock, ShieldCheck, KeyRound, Zap, ArrowRight, Fingerprint } from "lucide-react";
import { useAuth } from "@/context/AuthContext";

export const Route = createFileRoute("/")({
  component: Landing,
});

function Landing() {
  const { isAuthenticated } = useAuth();
  if (isAuthenticated) return <Navigate to="/chat" />;

  return (
    <div className="min-h-screen grid-bg">
      <header className="glass sticky top-0 z-30 px-6 py-3">
        <div className="mx-auto flex max-w-7xl items-center justify-between">
          <Link to="/" className="flex items-center gap-2">
            <div className="grid h-8 w-8 place-items-center rounded-lg gradient-cyber glow">
              <Lock className="h-4 w-4 text-primary-foreground" />
            </div>
            <span className="font-mono text-lg font-bold tracking-tight">CIPHER</span>
          </Link>
          <nav className="flex items-center gap-2">
            <Link to="/login" className="rounded-md px-3 py-2 text-sm hover:bg-secondary">Sign in</Link>
            <Link to="/register" className="rounded-md gradient-cyber px-4 py-2 text-sm font-medium text-primary-foreground glow">
              Get started
            </Link>
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-6 py-20">
        <motion.div
          initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6 }}
          className="mx-auto max-w-3xl text-center"
        >
          <div className="mx-auto mb-6 inline-flex items-center gap-2 rounded-full border border-border glass px-3 py-1 font-mono text-xs">
            <span className="h-2 w-2 rounded-full bg-[var(--success)] pulse-ring" />
            Zero-knowledge · AES-256 · Curve25519
          </div>
          <h1 className="text-balance text-5xl font-bold tracking-tight md:text-7xl">
            Messaging built for the <span className="text-gradient-cyber">paranoid</span>.
          </h1>
          <p className="mx-auto mt-6 max-w-xl text-lg text-muted-foreground">
            End-to-end encrypted, real-time messaging with verifiable key fingerprints,
            tamper detection, and self-destructing messages.
          </p>
          <div className="mt-10 flex flex-wrap justify-center gap-3">
            <Link to="/register" className="inline-flex items-center gap-2 rounded-lg gradient-cyber px-6 py-3 font-medium text-primary-foreground glow">
              Open the channel <ArrowRight className="h-4 w-4" />
            </Link>
            <Link to="/login" className="rounded-lg border border-border glass px-6 py-3 font-medium">
              I have an account
            </Link>
          </div>
        </motion.div>

        <div className="mx-auto mt-24 grid max-w-5xl gap-4 md:grid-cols-3">
          {[
            { icon: ShieldCheck, title: "End-to-End Encrypted", text: "Messages decrypted only on your device. Servers see ciphertext." },
            { icon: Fingerprint, title: "Key Fingerprints",     text: "Verify identity out-of-band with displayed safety numbers." },
            { icon: Zap,         title: "Real-Time Delivery",   text: "WebSocket transport with delivery + read receipts." },
            { icon: KeyRound,    title: "Forward Secrecy",      text: "Per-message ratcheting keys — past sessions stay safe." },
            { icon: Lock,        title: "Tamper Detection",     text: "Signature mismatches surface immediately in the UI." },
            { icon: ShieldCheck, title: "Self-Destruct",        text: "Set message TTLs that wipe on both sides automatically." },
          ].map((f, i) => (
            <motion.div
              key={f.title}
              initial={{ opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.4, delay: i * 0.05 }}
              className="glass rounded-2xl p-6"
            >
              <f.icon className="h-6 w-6 text-primary" />
              <h3 className="mt-4 font-semibold">{f.title}</h3>
              <p className="mt-2 text-sm text-muted-foreground">{f.text}</p>
            </motion.div>
          ))}
        </div>
      </main>

      <footer className="border-t border-border/50 py-8 text-center text-xs text-muted-foreground">
        <span className="font-mono">CIPHER · v1.0.0 · TLS 1.3 · session secured</span>
      </footer>
    </div>
  );
}
