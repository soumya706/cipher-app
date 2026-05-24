import { useEffect, useState } from "react";
import { Mail } from "lucide-react";
import {
  Globe, Image as ImageIcon, FileText,
  ShieldCheck, Bell, KeyRound, X
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";

export interface Notification {
  id: string;
  contactId: string;
  contactName: string;
  preview: string;
  kind: "message" | "image" | "file" | "destruct";
  timestamp: number;
}

export function NotificationDropdown({
  open, onClose, items, totalUnread, onJump,
}: {
  open: boolean;
  onClose: () => void;
  items: Notification[];
  totalUnread: number;
  onJump: (contactId: string) => void;
}) {
  return (
    <AnimatePresence>
      {open && (
        <>
          <div className="fixed inset-0 z-30" onClick={onClose} />
          <motion.div
            initial={{ opacity: 0, y: -6, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.97 }}
            transition={{ duration: 0.15 }}
            className="glass-strong absolute right-0 z-40 mt-2 w-80 overflow-hidden rounded-2xl border border-border shadow-soft"
          >
            <div className="flex items-center justify-between border-b border-border px-4 py-3">
              <div className="flex items-center gap-2">
                <Bell className="h-4 w-4 text-primary" />
                <span className="font-semibold">Notifications</span>
                {totalUnread > 0 && (
                  <span className="rounded-full bg-primary/15 px-1.5 py-0.5 font-mono text-[10px] text-primary">
                    {totalUnread} unread
                  </span>
                )}
              </div>
              <button onClick={onClose} className="rounded-md p-1 text-muted-foreground hover:bg-secondary"><X className="h-4 w-4" /></button>
            </div>
            <div className="scrollbar-thin max-h-80 overflow-y-auto p-1.5">
              {items.length === 0 ? (
                <div className="px-4 py-6 text-center text-xs text-muted-foreground">You're all caught up.</div>
              ) : (
                items.map((n) => {
                  const Icon =
                    n.kind === "image" ? ImageIcon :
                    n.kind === "file" ? FileText :
                    n.kind === "destruct" ? KeyRound : Mail;
                  return (
                    <button
                      key={n.id}
                      onClick={() => { onJump(n.contactId); onClose(); }}
                      className="flex w-full items-start gap-3 rounded-lg p-2.5 text-left transition hover:bg-secondary/60"
                    >
                      <div className="grid h-8 w-8 shrink-0 place-items-center rounded-full gradient-cyber text-primary-foreground">
                        <Icon className="h-3.5 w-3.5" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between">
                          <span className="truncate text-sm font-semibold">{n.contactName}</span>
                          <span className="font-mono text-[10px] text-muted-foreground">
                            {timeAgo(n.timestamp)}
                          </span>
                        </div>
                        <p className="truncate text-xs text-muted-foreground">{n.preview}</p>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
            <div className="flex items-center justify-between border-t border-border px-4 py-2 font-mono text-[10px] text-muted-foreground">
              <span className="inline-flex items-center gap-1.5"><ShieldCheck className="h-3 w-3 text-[var(--success)]" /> Encrypted feed</span>
              <span className="inline-flex items-center gap-1.5"><Globe className="h-3 w-3" /> live</span>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}

function timeAgo(ts: number) {
  const s = Math.floor((Date.now() - ts) / 1000);
  if (s < 60) return `${s}s`;
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  if (s < 86400) return `${Math.floor(s / 3600)}h`;
  return `${Math.floor(s / 86400)}d`;
}

export function useCountdown(expiresAt?: number) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!expiresAt) return;
    const id = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(id);
  }, [expiresAt]);
  if (!expiresAt) return null;
  const ms = Math.max(0, expiresAt - now);
  const s = Math.ceil(ms / 1000);
  if (s >= 3600) return `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}m`;
  if (s >= 60) return `${Math.floor(s / 60)}m ${s % 60}s`;
  return `${s}s`;
}

export function totalUnread(contacts: { unread: number }[]) {
  return contacts.reduce((acc, c) => acc + (c.unread || 0), 0);
}
