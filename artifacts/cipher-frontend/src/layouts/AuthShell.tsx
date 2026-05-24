import { Link } from "@tanstack/react-router";
import { motion } from "framer-motion";
import { Lock } from "lucide-react";
import type { ReactNode } from "react";

export function AuthShell({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  return (
    <div className="min-h-screen grid-bg">
      <div className="mx-auto flex min-h-screen max-w-6xl items-center justify-center px-4 py-10">
        <div className="grid w-full gap-8 lg:grid-cols-2 lg:gap-16">
          <motion.div
            initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }}
            className="hidden flex-col justify-between lg:flex"
          >
            <Link to="/" className="flex items-center gap-2">
              <div className="grid h-9 w-9 place-items-center rounded-lg gradient-cyber glow">
                <Lock className="h-4 w-4 text-primary-foreground" />
              </div>
              <span className="font-mono text-lg font-bold">CIPHER</span>
            </Link>
            <div>
              <h2 className="text-4xl font-bold tracking-tight">
                Encryption is a <span className="text-gradient-cyber">human right.</span>
              </h2>
              <p className="mt-4 max-w-md text-muted-foreground">
                Cipher uses zero-knowledge architecture and per-message key ratcheting so
                only you and your recipient can read what's said.
              </p>
              <div className="mt-8 grid grid-cols-3 gap-3 font-mono text-xs text-muted-foreground">
                <Stat k="256" v="bit AES" />
                <Stat k="0" v="server reads" />
                <Stat k="∞" v="forward secrecy" />
              </div>
            </div>
            <p className="font-mono text-xs text-muted-foreground">
              session://encrypted · cert valid · TLS 1.3
            </p>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
            className="glass-strong w-full rounded-2xl p-8 md:p-10"
          >
            <div className="mb-6 lg:hidden">
              <Link to="/" className="flex items-center gap-2">
                <div className="grid h-8 w-8 place-items-center rounded-lg gradient-cyber">
                  <Lock className="h-4 w-4 text-primary-foreground" />
                </div>
                <span className="font-mono font-bold">CIPHER</span>
              </Link>
            </div>
            <h1 className="text-2xl font-bold">{title}</h1>
            <p className="mb-6 mt-1 text-sm text-muted-foreground">{subtitle}</p>
            {children}
          </motion.div>
        </div>
      </div>
    </div>
  );
}

function Stat({ k, v }: { k: string; v: string }) {
  return (
    <div className="rounded-lg glass p-3 text-center">
      <div className="text-lg font-bold text-foreground">{k}</div>
      <div className="text-[10px] uppercase tracking-wider">{v}</div>
    </div>
  );
}
