import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Search, MessageSquare, Settings, Moon, Sun, LogOut, Lock, Shield } from "lucide-react";

interface Action {
  id: string;
  label: string;
  hint?: string;
  icon: any;
  run: () => void;
}

export function CommandPalette({
  open, onClose, actions,
}: { open: boolean; onClose: () => void; actions: Action[] }) {
  const [q, setQ] = useState("");

  useEffect(() => { if (open) setQ(""); }, [open]);

  const filtered = actions.filter((a) => a.label.toLowerCase().includes(q.toLowerCase()));

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/60 px-4 pt-[15vh] backdrop-blur-sm"
          onClick={onClose}
        >
          <motion.div
            initial={{ y: -10, scale: 0.97, opacity: 0 }}
            animate={{ y: 0, scale: 1, opacity: 1 }}
            exit={{ y: -10, scale: 0.97, opacity: 0 }}
            transition={{ type: "spring", stiffness: 320, damping: 28 }}
            onClick={(e) => e.stopPropagation()}
            className="glass-strong w-full max-w-xl overflow-hidden rounded-2xl shadow-soft"
          >
            <div className="flex items-center gap-3 border-b border-border px-4 py-3">
              <Search className="h-4 w-4 text-muted-foreground" />
              <input
                autoFocus
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Type a command…"
                className="w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground"
              />
              <kbd className="rounded border border-border bg-secondary px-1.5 py-0.5 font-mono text-[10px]">ESC</kbd>
            </div>
            <ul className="max-h-[40vh] overflow-y-auto p-2 scrollbar-thin">
              {filtered.length === 0 && (
                <li className="px-3 py-6 text-center text-sm text-muted-foreground">No matching commands</li>
              )}
              {filtered.map((a) => (
                <li key={a.id}>
                  <button
                    onClick={() => { a.run(); onClose(); }}
                    className="group flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm transition hover:bg-primary/15"
                  >
                    <a.icon className="h-4 w-4 text-muted-foreground group-hover:text-primary" />
                    <span className="flex-1">{a.label}</span>
                    {a.hint && <span className="font-mono text-[10px] text-muted-foreground">{a.hint}</span>}
                  </button>
                </li>
              ))}
            </ul>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export const ICONS = { Search, MessageSquare, Settings, Moon, Sun, LogOut, Lock, Shield };
