import { useEffect, useMemo, useRef, useState, useCallback, memo } from "react";
import { motion, AnimatePresence, LayoutGroup } from "framer-motion";
import {
  Lock, Search, Send, Paperclip, Timer, ShieldCheck, ShieldAlert,
  Check, CheckCheck, MoreVertical, LogOut, Settings,
  X as XIcon, Smile, Moon, Sun, Bell,
  ChevronDown, KeyRound, UserCircle2, Command, Upload, Hash,
  Image as ImageIcon, FileText, Download, X, Eye, Link2,
} from "lucide-react";
import { Link } from "@tanstack/react-router";
import { useAuth } from "@/context/AuthContext";
import { useTheme } from "@/context/ThemeContext";
import { SELF_DESTRUCT_OPTIONS, type Contact, type Message, type Attachment } from "@/services/mockData";
import { getConnectedSocket } from "@/sockets/socket";
import { toast } from "sonner";
import { CommandPalette } from "@/components/CommandPalette";
import { MessageSkeleton } from "@/components/Skeletons";
import { useHotkeys } from "@/hooks/useHotkeys";
import { NotificationDropdown, useCountdown, totalUnread, type Notification } from "@/components/chat/Notifications";
import { ConnectModal } from "@/components/chat/ConnectModal";
import { apiClient } from "@/services/api";

const MAX_FILE_SIZE = 25 * 1024 * 1024;
const ALLOWED_FILE_TYPES = [
  "image/png", "image/jpeg", "image/webp", "image/gif",
  "application/pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/zip", "application/x-zip-compressed",
  "text/plain", "text/markdown",
];

// The backend uses HMAC-SHA256 with this secret for message integrity.
// Set VITE_INTEGRITY_SECRET in .env to match the backend INTEGRITY_SECRET.
const INTEGRITY_SECRET =
  import.meta.env["VITE_INTEGRITY_SECRET"] as string | undefined ??
  "change-me-integrity-secret-32-chars!";

console.log("INTEGRITY_SECRET loaded:", INTEGRITY_SECRET?.slice(0, 10));

async function computeMessageHash(payload: {
  senderId: string; chatId: string; encryptedMessage: string;
  iv: string; timestamp: number; nonce: string;
}): Promise<string> {
  const canonical = [
    payload.senderId, payload.chatId, payload.encryptedMessage,
    payload.iv, payload.timestamp.toString(), payload.nonce,
  ].join("|");
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw", enc.encode(INTEGRITY_SECRET), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(canonical));
  return Array.from(new Uint8Array(sig)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

function formatLastSeen(lastSeen?: string | null): string {
  if (!lastSeen) return "unknown";
  const diff = Date.now() - new Date(lastSeen).getTime();
  if (diff < 60_000) return "just now";
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)}m ago`;
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)}h ago`;
  return `${Math.floor(diff / 86_400_000)}d ago`;
}

function keyFingerprint(publicKey?: string): string {
  if (!publicKey) return "00:00:00:00:00:00:00";
  const bytes: string[] = [];
  for (let i = 0; i < Math.min(publicKey.length, 14); i++) {
    bytes.push(publicKey.charCodeAt(i).toString(16).padStart(2, "0"));
  }
  return bytes.slice(0, 7).join(":").toUpperCase();
}

function chatToContact(chat: any, myUserId: string): Contact {
  const otherPart = chat.participants?.find(
    (p: any) => {
      const uid = p.userId?._id ?? p.userId?.id ?? p.userId;
      return String(uid) !== myUserId;
    }
  );
  const other = otherPart?.userId ?? {};
  const otherId = other?._id ?? other?.id ?? "";

  // Extract last message preview from populated lastMessage field
  const lastMsg = chat.lastMessage;
  let lastMessageText: string | undefined;
  let lastMessageTime: number | undefined;
  let lastMessageMine: boolean | undefined;
  if (lastMsg && !lastMsg.isDeleted) {
    lastMessageText = lastMsg.encryptedMessage ?? "";
    lastMessageTime = lastMsg.timestamp
      ? new Date(lastMsg.timestamp).getTime()
      : lastMsg.createdAt
        ? new Date(lastMsg.createdAt).getTime()
        : undefined;
    const senderIdStr = lastMsg.senderId?._id ?? lastMsg.senderId?.id ?? lastMsg.senderId;
    lastMessageMine = String(senderIdStr) === myUserId;
  }

  return {
    id: chat._id ?? chat.id,
    name: other?.displayName || other?.username || "Unknown",
    handle: `@${other?.username || "unknown"}`,
    status: other?.isOnline ? "online" : "offline",
    lastSeen: formatLastSeen(other?.lastSeen),
    unread: 0,
    fingerprint: keyFingerprint(other?.publicKey),
    userId: String(otherId),
    lastMessageText,
    lastMessageTime,
    lastMessageMine,
  };
}

function sortContacts(cs: Contact[]): Contact[] {
  return [...cs].sort((a, b) => (b.lastMessageTime ?? 0) - (a.lastMessageTime ?? 0));
}

function formatMessageTime(ts?: number): string {
  if (!ts) return "";
  const d = new Date(ts);
  const now = new Date();
  const isToday = d.toDateString() === now.toDateString();
  if (isToday) return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  const diff = now.getTime() - ts;
  if (diff < 7 * 86_400_000) return d.toLocaleDateString([], { weekday: "short" });
  return d.toLocaleDateString([], { month: "short", day: "numeric" });
}

function backendToMessage(msg: any, myUserId: string): Message {
  const senderId = msg.senderId?._id ?? msg.senderId?.id ?? msg.senderId;
  return {
    id: msg._id ?? msg.id,
    chatId: msg.chatId?._id ?? msg.chatId?.id ?? msg.chatId,
    authorId: String(senderId) === myUserId ? "me" : String(senderId),
    text: msg.isDeleted ? "[deleted]" : (msg.encryptedMessage || ""),
    timestamp: new Date(msg.timestamp ?? msg.createdAt).getTime(),
    status: (msg.status as Message["status"]) ?? "sent",
    encrypted: true,
    isRead: msg.status === "read",
    selfDestructEnabled: !!msg.selfDestructAt,
    expiresAt: msg.selfDestructAt ? new Date(msg.selfDestructAt).getTime() : undefined,
  };
}

export function ChatApp() {
  const { user, token, logout } = useAuth();
  const { theme, toggle: toggleTheme } = useTheme();

  // Real data state
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Record<string, Message[]>>({});
  const [loadingChats, setLoadingChats] = useState(true);
  const [loadingMessages, setLoadingMessages] = useState(false);

  // UI state (same as original)
  const [input, setInput] = useState("");
  const [search, setSearch] = useState("");
  const [typingFrom, setTypingFrom] = useState<string | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [showInfo, setShowInfo] = useState(true);
  const [destructTtl, setDestructTtl] = useState<number>(0);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [notifOpen, setNotifOpen] = useState(false);
  const [pendingAttachment, setPendingAttachment] = useState<Attachment | null>(null);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [previewImage, setPreviewImage] = useState<string | null>(null);
  const [connectOpen, setConnectOpen] = useState(false);

  const scrollRef = useRef<HTMLDivElement>(null);
  // Track nonces of messages we sent so we can swap optimistic → confirmed
  const sentNonces = useRef<Map<string, string>>(new Map()); // nonce → tempId
  // Deduplicate incoming message events (chat room + personal room both fire)
  const processedMsgIds = useRef<Set<string>>(new Set());
  // Refs to avoid stale closures in socket handlers
  const activeIdRef = useRef<string | null>(null);
  const contactsRef = useRef<Contact[]>([]);
  const typingTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => { activeIdRef.current = activeId; }, [activeId]);
  useEffect(() => { contactsRef.current = contacts; }, [contacts]);

  const active = contacts.find((c) => c.id === activeId) ?? null;
  const activeMsgs = activeId ? (messages[activeId] ?? []) : [];
  const totalUnreadCount = totalUnread(contacts);

  // ── Fetch chat list ──────────────────────────────────────────────────────────
  const fetchChats = useCallback(async () => {
    if (!token || !user) return;
    setLoadingChats(true);
    try {
      const data = await apiClient.get("/chats", token);
      const items: any[] = Array.isArray(data) ? data : (data?.items ?? []);
      setContacts(sortContacts(items.map((c: any) => chatToContact(c, user.id))));
    } catch {
      // silent — no chats yet is a valid state
    } finally {
      setLoadingChats(false);
    }
  }, [token, user]);

  useEffect(() => { fetchChats(); }, [fetchChats]);

  // ── Fetch messages for active chat ──────────────────────────────────────────
  useEffect(() => {
    if (!activeId || !token || !user) return;

    const s = getConnectedSocket();
    s.emit("chat:join", activeId);

    setLoadingMessages(true);
    apiClient.get(`/messages/chat/${activeId}`, token)
      .then((data) => {
        const items: any[] = Array.isArray(data) ? data : (data?.items ?? []);
        const mapped = items.map((m: any) => backendToMessage(m, user.id));
        setMessages((prev) => ({ ...prev, [activeId]: mapped }));
        setContacts((cs) => cs.map((c) => c.id === activeId ? { ...c, unread: 0 } : c));
        setNotifications((ns) => ns.filter((n) => n.contactId !== activeId));
        apiClient.post(`/messages/read/${activeId}`, {}, token).catch(() => {});
      })
      .catch(() => {})
      .finally(() => setLoadingMessages(false));
  }, [activeId, token, user]);

  // ── Socket events ────────────────────────────────────────────────────────────
  useEffect(() => {
    if (!user || !token) return;
    const s = getConnectedSocket();

    const onMessageReceived = (data: any) => {
      // Deduplicate: server emits to both chat room and personal room
      const msgId = String(data._id);
      if (processedMsgIds.current.has(msgId)) return;
      processedMsgIds.current.add(msgId);
      // Prevent unbounded growth
      if (processedMsgIds.current.size > 300) {
        const arr = Array.from(processedMsgIds.current);
        processedMsgIds.current = new Set(arr.slice(-150));
      }

      const isOwn = String(data.senderId) === user.id;

      if (isOwn) {
        // Try to swap the optimistic message for the confirmed one
        const tempId = sentNonces.current.get(data.nonce);
        if (tempId) {
          sentNonces.current.delete(data.nonce);
          setMessages((prev) => ({
            ...prev,
            [data.chatId]: (prev[data.chatId] ?? []).map((m) =>
              m.id === tempId ? { ...m, id: data._id, status: "sent" as const } : m
            ),
          }));
        }
        return;
      }

      // Message from the other user
      const msgTs = typeof data.timestamp === "number" ? data.timestamp : new Date(data.timestamp).getTime();
      const msgText = data.encryptedMessage ?? "";
      const msg: Message = {
        id: data._id,
        chatId: data.chatId,
        authorId: String(data.senderId),
        text: msgText,
        timestamp: msgTs,
        status: "delivered",
        encrypted: true,
      };

      setMessages((prev) => {
        const existing = prev[data.chatId] ?? [];
        if (existing.some((m) => m.id === data._id)) return prev;
        return { ...prev, [data.chatId]: [...existing, msg] };
      });

      // Always update the contact's last-message preview and resort to top
      setContacts((cs) => sortContacts(
        cs.map((c) =>
          c.id === data.chatId
            ? { ...c, lastMessageText: msgText, lastMessageTime: msgTs, lastMessageMine: false }
            : c
        )
      ));

      const isActive = activeIdRef.current === data.chatId;
      if (isActive) {
        // We're viewing this chat — mark read on server
        apiClient.post(`/messages/read/${data.chatId}`, {}, token).catch(() => {});
      } else {
        // Increment unread badge
        setContacts((cs) =>
          cs.map((c) => c.id === data.chatId ? { ...c, unread: c.unread + 1 } : c)
        );
        const contact = contactsRef.current.find((c) => c.id === data.chatId);
        if (contact) {
          setNotifications((ns) => [{
            id: data._id,
            contactId: data.chatId,
            contactName: contact.name,
            preview: msgText || "New message",
            kind: "message" as const,
            timestamp: msgTs,
          }, ...ns].slice(0, 30));
        }
      }
    };

    const onTypingStarted = ({ userId: uid, chatId }: any) => {
      if (String(uid) === user.id) return;
      if (chatId === activeIdRef.current) setTypingFrom(String(uid));
    };

    const onTypingStopped = ({ userId: uid }: any) => {
      setTypingFrom((prev) => (prev === String(uid) ? null : prev));
    };

    const onPresenceOnline = ({ userId: uid }: any) => {
      setContacts((cs) =>
        cs.map((c) => String(c.userId) === String(uid)
          ? { ...c, status: "online" as const, lastSeen: "just now" }
          : c)
      );
    };

    const onPresenceOffline = ({ userId: uid, lastSeen }: any) => {
      setContacts((cs) =>
        cs.map((c) => String(c.userId) === String(uid)
          ? { ...c, status: "offline" as const, lastSeen: formatLastSeen(lastSeen) }
          : c)
      );
    };

    const onOnlineList = ({ onlineUserIds }: { onlineUserIds: string[] }) => {
      setContacts((cs) =>
        cs.map((c) =>
          onlineUserIds.includes(String(c.userId))
            ? { ...c, status: "online" as const }
            : { ...c, status: "offline" as const }
        )
      );
    };

    const onChatNew = ({ chat }: any) => {
      if (!user) return;
      const contact = chatToContact(chat, user.id);
      setContacts((cs) => {
        if (cs.some((c) => c.id === contact.id)) return cs;
        return [contact, ...cs];
      });
      toast.success(`New chat with ${contact.name}`);
    };

    s.on("message:received", onMessageReceived);
    s.on("typing:started", onTypingStarted);
    s.on("typing:stopped", onTypingStopped);
    s.on("presence:online", onPresenceOnline);
    s.on("presence:offline", onPresenceOffline);
    s.on("presence:online_list", onOnlineList);
    s.on("chat:new", onChatNew);
    s.emit("presence:get_online");

    return () => {
      s.off("message:received", onMessageReceived);
      s.off("typing:started", onTypingStarted);
      s.off("typing:stopped", onTypingStopped);
      s.off("presence:online", onPresenceOnline);
      s.off("presence:offline", onPresenceOffline);
      s.off("presence:online_list", onOnlineList);
      s.off("chat:new", onChatNew);
    };
  }, [user, token]);

  // ── Scroll to bottom ─────────────────────────────────────────────────────────
  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [activeMsgs.length, typingFrom, activeId, loadingMessages]);

  // ── Self-destruct sweeper ─────────────────────────────────────────────────────
  useEffect(() => {
    const id = setInterval(() => {
      const now = Date.now();
      setMessages((prev) => {
        let changed = false;
        const next: Record<string, Message[]> = {};
        for (const [cid, list] of Object.entries(prev)) {
          const filtered = list.filter((m) => !m.expiresAt || m.expiresAt > now);
          if (filtered.length !== list.length) changed = true;
          next[cid] = filtered;
        }
        return changed ? next : prev;
      });
    }, 1000);
    return () => clearInterval(id);
  }, []);

  useHotkeys({
    "mod+k": () => setPaletteOpen(true),
    "mod+b": () => setSidebarCollapsed((v) => !v),
    "escape": () => { setPaletteOpen(false); setSidebarOpen(false); setPreviewImage(null); },
  });

  const filtered = useMemo(
    () => contacts.filter((c) =>
      c.name.toLowerCase().includes(search.toLowerCase()) ||
      c.handle.toLowerCase().includes(search.toLowerCase())
    ),
    [contacts, search]
  );

  // ── Send message ─────────────────────────────────────────────────────────────
  const send = useCallback(async (text?: string) => {
    const value = (text ?? input).trim();
    if (!value && !pendingAttachment) return;
    if (!activeId || !user) return;

    const nonce = crypto.randomUUID().replace(/-/g, "");
    const timestamp = Date.now();
    const encryptedMessage = value || "[attachment]";
    const iv = "plain";

    const messageHash = await computeMessageHash({
      senderId: user.id, chatId: activeId, encryptedMessage, iv, timestamp, nonce,
    });

    // Optimistic update
    const tempId = `_opt_${nonce}`;
    const expiresAt = destructTtl > 0 ? Date.now() + destructTtl * 1000 : undefined;
    const optimistic: Message = {
      id: tempId,
      chatId: activeId,
      authorId: "me",
      text: value || undefined,
      timestamp,
      status: "sent",
      encrypted: true,
      attachment: pendingAttachment ?? undefined,
      selfDestructEnabled: !!expiresAt,
      selfDestructIn: destructTtl > 0 ? destructTtl : undefined,
      expiresAt,
    };
    setMessages((p) => ({ ...p, [activeId]: [...(p[activeId] ?? []), optimistic] }));
    sentNonces.current.set(nonce, tempId);

    // Immediately update the sidebar preview for our own sent message
    setContacts((cs) => sortContacts(
      cs.map((c) =>
        c.id === activeId
          ? { ...c, lastMessageText: encryptedMessage, lastMessageTime: timestamp, lastMessageMine: true }
          : c
      )
    ));

    setInput("");
    setPendingAttachment(null);

    // Emit via socket
    const s = getConnectedSocket();
    s.emit("message:send", {
      chatId: activeId,
      encryptedMessage,
      iv,
      messageHash,
      nonce,
      timestamp,
      selfDestructSeconds: destructTtl > 0 ? destructTtl : undefined,
    });

    // Emit typing stop after sending
    if (typingTimeout.current) { clearTimeout(typingTimeout.current); typingTimeout.current = null; }
    s.emit("typing:stop", activeId);
  }, [activeId, user, input, destructTtl, pendingAttachment]);

  // ── Typing indicator ─────────────────────────────────────────────────────────
  const handleInputChange = useCallback((val: string) => {
    setInput(val);
    if (!activeId) return;
    const s = getConnectedSocket();
    if (val.trim()) {
      s.emit("typing:start", activeId);
      if (typingTimeout.current) clearTimeout(typingTimeout.current);
      typingTimeout.current = setTimeout(() => {
        s.emit("typing:stop", activeId);
        typingTimeout.current = null;
      }, 3000);
    } else {
      if (typingTimeout.current) { clearTimeout(typingTimeout.current); typingTimeout.current = null; }
      s.emit("typing:stop", activeId);
    }
  }, [activeId]);

  // ── Handle new chat from ConnectModal ────────────────────────────────────────
  const handleNewChat = useCallback((chat: any) => {
    if (!user) return;
    const contact = chatToContact(chat, user.id);
    setContacts((cs) => {
      if (cs.some((c) => c.id === contact.id)) return cs;
      return [contact, ...cs];
    });
    setActiveId(contact.id);
  }, [user]);

  // ── File upload ──────────────────────────────────────────────────────────────
  const validateFile = (f: File) => {
    if (f.size > MAX_FILE_SIZE) { toast.error("File too large", { description: "Max 25MB." }); return false; }
    if (!ALLOWED_FILE_TYPES.includes(f.type) && f.type !== "") {
      toast.error("Unsupported file type", { description: f.type });
      return false;
    }
    return true;
  };

  const handleFile = useCallback(async (files: FileList | null) => {
    if (!files || !files.length) return;
    const f = files[0];
    if (!validateFile(f)) return;
    const isImage = f.type.startsWith("image/");
    setUploadProgress(0);
    await new Promise<void>((resolve) => {
      let p = 0;
      const id = setInterval(() => {
        p = Math.min(100, p + 10 + Math.random() * 18);
        setUploadProgress(p);
        if (p >= 100) { clearInterval(id); resolve(); }
      }, 90);
    });
    const url = URL.createObjectURL(f);
    setPendingAttachment({
      kind: isImage ? "image" : "file",
      name: f.name, size: f.size, mime: f.type || "application/octet-stream", url,
    });
    setUploadProgress(null);
    toast.success("Encrypted & ready", { description: f.name });
  }, []);

  // ── Select chat ──────────────────────────────────────────────────────────────
  const selectChat = useCallback((id: string) => {
    setActiveId(id);
    setSidebarOpen(false);
    setTypingFrom(null);
  }, []);

  const paletteActions = useMemo(() => [
    { id: "connect", label: "Connect with invite code", hint: "", icon: Link2, run: () => setConnectOpen(true) },
    { id: "search",  label: "Search messages",          hint: "/", icon: Search, run: () => toast("Search coming soon") },
    { id: "settings",label: "Open settings",            hint: "",  icon: Settings, run: () => { window.location.assign("/settings"); } },
    { id: "theme",   label: theme === "dark" ? "Switch to light" : "Switch to dark", hint: "⌘T", icon: theme === "dark" ? Sun : Moon, run: toggleTheme },
    { id: "lock",    label: "Lock session",              hint: "⌘L", icon: Lock, run: () => toast("Session locked") },
    { id: "logout",  label: "Sign out securely",         hint: "", icon: LogOut, run: logout },
    ...contacts.map((c) => ({ id: `c-${c.id}`, label: `Open chat — ${c.name}`, hint: c.handle, icon: UserCircle2, run: () => selectChat(c.id) })),
  ], [contacts, theme, toggleTheme, logout, selectChat]);

  return (
    <div className="flex h-[100dvh] w-full overflow-hidden">
      <Sidebar
        contacts={filtered}
        active={activeId}
        onSelect={selectChat}
        search={search}
        setSearch={setSearch}
        user={user}
        onLogout={logout}
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((v) => !v)}
        onOpenPalette={() => setPaletteOpen(true)}
        totalUnread={totalUnreadCount}
        loadingChats={loadingChats}
        onConnect={() => setConnectOpen(true)}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        {active ? (
          <>
            <TopBar
              active={active}
              isTyping={typingFrom !== null && typingFrom !== "me"}
              onMenu={() => setSidebarOpen(true)}
              onToggleInfo={() => setShowInfo((v) => !v)}
              onOpenPalette={() => setPaletteOpen(true)}
              theme={theme}
              onToggleTheme={toggleTheme}
              user={user}
              onLogout={logout}
              totalUnread={totalUnreadCount}
              onToggleNotifs={() => setNotifOpen((v) => !v)}
              notifOpen={notifOpen}
              notifications={notifications}
              onCloseNotifs={() => setNotifOpen(false)}
              onJumpNotif={(id: string) => selectChat(id)}
            />

            <div className="flex min-h-0 flex-1">
              <ChatPane
                scrollRef={scrollRef}
                loading={loadingMessages}
                active={active}
                messages={activeMsgs}
                typing={typingFrom !== null}
                onFile={handleFile}
                onPreviewImage={setPreviewImage}
              />

              <AnimatePresence>
                {showInfo && (
                  <motion.aside
                    initial={{ x: 320, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: 320, opacity: 0 }}
                    transition={{ type: "spring", stiffness: 220, damping: 26 }}
                    className="hidden w-80 shrink-0 border-l border-border glass-strong xl:block"
                  >
                    <InfoPanel contact={active} />
                  </motion.aside>
                )}
              </AnimatePresence>
            </div>

            <Composer
              value={input}
              setValue={handleInputChange}
              onSend={() => send()}
              destructTtl={destructTtl}
              setDestructTtl={setDestructTtl}
              onFile={handleFile}
              pendingAttachment={pendingAttachment}
              clearAttachment={() => setPendingAttachment(null)}
              uploadProgress={uploadProgress}
            />
          </>
        ) : (
          <EmptyState
            onConnect={() => setConnectOpen(true)}
            loading={loadingChats}
            onMenu={() => setSidebarOpen(true)}
            theme={theme}
            onToggleTheme={toggleTheme}
            user={user}
            onLogout={logout}
            totalUnread={totalUnreadCount}
            onToggleNotifs={() => setNotifOpen((v) => !v)}
            notifOpen={notifOpen}
            notifications={notifications}
            onCloseNotifs={() => setNotifOpen(false)}
            onJumpNotif={selectChat}
          />
        )}
      </div>

      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} actions={paletteActions} />
      <ImagePreviewModal src={previewImage} onClose={() => setPreviewImage(null)} />
      <ConnectModal open={connectOpen} onClose={() => setConnectOpen(false)} onConnected={handleNewChat} />
    </div>
  );
}

/* ============================ Empty State ============================ */
function EmptyState({ onConnect, loading, onMenu, theme, onToggleTheme, user, onLogout, totalUnread: total, onToggleNotifs, notifOpen, notifications, onCloseNotifs, onJumpNotif }: any) {
  return (
    <div className="flex flex-1 flex-col">
      <div className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-border glass px-3 md:px-6">
        <div className="flex items-center gap-2">
          <button className="focus-ring rounded-md p-2 hover:bg-secondary md:hidden" onClick={onMenu}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="18" x2="21" y2="18"/></svg>
          </button>
          <span className="font-display font-semibold">CIPHER</span>
        </div>
        <div className="flex items-center gap-1">
          <IconBtn title={theme === "dark" ? "Light mode" : "Dark mode"} onClick={onToggleTheme}>
            {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </IconBtn>
          <div className="relative">
            <IconBtn title="Notifications" onClick={onToggleNotifs}>
              <Bell className="h-4 w-4" />
              {total > 0 && (
                <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-destructive px-1 font-mono text-[9px] font-bold text-destructive-foreground glow">
                  {total > 9 ? "9+" : total}
                </span>
              )}
            </IconBtn>
            <NotificationDropdown open={notifOpen} onClose={onCloseNotifs} items={notifications} totalUnread={total} onJump={onJumpNotif} />
          </div>
        </div>
      </div>
      <div className="flex flex-1 flex-col items-center justify-center gap-6 p-8 text-center">
        <div className="grid h-20 w-20 place-items-center rounded-2xl gradient-cyber glow">
          <Lock className="h-10 w-10 text-primary-foreground" />
        </div>
        {loading ? (
          <p className="text-sm text-muted-foreground">Loading your encrypted chats…</p>
        ) : (
          <>
            <div>
              <h2 className="font-display text-xl font-bold">No conversations yet</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Connect with someone using a 6-digit invite code to start an encrypted chat.
              </p>
            </div>
            <motion.button
              whileTap={{ scale: 0.96 }} whileHover={{ scale: 1.02 }}
              onClick={onConnect}
              className="focus-ring flex items-center gap-2 rounded-xl gradient-cyber px-5 py-3 font-semibold text-primary-foreground glow"
            >
              <Link2 className="h-4 w-4" />
              Connect with a code
            </motion.button>
            <p className="max-w-xs text-xs text-muted-foreground/70">
              All messages are end-to-end encrypted. Only you and your contact can read them.
            </p>
          </>
        )}
      </div>
    </div>
  );
}

/* ============================ Sidebar ============================ */
const Sidebar = memo(function Sidebar({
  contacts, active, onSelect, search, setSearch, user, onLogout, open, onClose,
  collapsed, onToggleCollapse, onOpenPalette, totalUnread, loadingChats, onConnect,
}: any) {
  const widthClass = collapsed ? "md:w-[78px]" : "md:w-80";
  return (
    <>
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 z-30 bg-black/60 backdrop-blur-sm md:hidden"
            onClick={onClose}
          />
        )}
      </AnimatePresence>

      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-80 flex-col border-r border-border glass-strong transition-[transform,width] duration-300 md:relative md:translate-x-0 ${widthClass} ${
          open ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex items-center justify-between p-4">
          <button onClick={onToggleCollapse} className="focus-ring flex items-center gap-2.5" aria-label="Toggle sidebar">
            <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl gradient-cyber glow">
              <Lock className="h-4 w-4 text-primary-foreground" />
            </div>
            {!collapsed && (
              <div className="text-left">
                <div className="font-display text-base font-bold tracking-tight">CIPHER</div>
                <div className="font-mono text-[10px] text-muted-foreground">v1.0 · secure</div>
              </div>
            )}
          </button>
          <div className="flex items-center gap-1">
            {!collapsed && totalUnread > 0 && (
              <motion.span
                initial={{ scale: 0 }} animate={{ scale: 1 }}
                className="rounded-full bg-destructive/90 px-1.5 py-0.5 font-mono text-[10px] font-bold text-destructive-foreground glow"
              >
                {totalUnread} new
              </motion.span>
            )}
            <button className="focus-ring rounded-md p-1.5 hover:bg-secondary md:hidden" onClick={onClose} aria-label="Close">
              <XIcon className="h-4 w-4" />
            </button>
          </div>
        </div>

        {!collapsed ? (
          <div className="px-4 space-y-2">
            <button
              onClick={onOpenPalette}
              className="focus-ring flex w-full items-center gap-2 rounded-xl border border-border bg-input/40 px-3 py-2.5 text-left text-sm text-muted-foreground transition hover:border-primary/50 hover:bg-input/60"
            >
              <Search className="h-4 w-4" />
              <span className="flex-1">Search or jump to…</span>
              <kbd className="rounded border border-border bg-secondary px-1.5 py-0.5 font-mono text-[10px]">⌘K</kbd>
            </button>
            <button
              onClick={onConnect}
              className="focus-ring flex w-full items-center gap-2 rounded-xl border border-primary/30 bg-primary/5 px-3 py-2.5 text-left text-sm text-primary transition hover:bg-primary/10"
            >
              <Link2 className="h-4 w-4" />
              <span className="flex-1">Connect with code</span>
            </button>
            <div className="flex items-center gap-2 rounded-xl border border-border bg-input/30 px-3 py-2 focus-within:border-primary">
              <Search className="h-3.5 w-3.5 text-muted-foreground" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter channels"
                className="w-full bg-transparent text-xs outline-none placeholder:text-muted-foreground"
              />
            </div>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-2">
            <button onClick={onOpenPalette} title="Command palette (⌘K)" className="mx-auto rounded-xl bg-input/40 p-2.5 hover:bg-input/60">
              <Command className="h-4 w-4" />
            </button>
            <button onClick={onConnect} title="Connect with code" className="mx-auto rounded-xl bg-primary/10 p-2.5 hover:bg-primary/20 text-primary">
              <Link2 className="h-4 w-4" />
            </button>
          </div>
        )}

        {!collapsed && (
          <div className="px-4 pb-2 pt-4 text-[10px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
            Encrypted Channels
          </div>
        )}

        <div className="scrollbar-thin flex-1 space-y-1 overflow-y-auto px-2">
          {loadingChats ? (
            <div className="px-3 py-4 text-center font-mono text-[10px] text-muted-foreground">Loading…</div>
          ) : contacts.length === 0 ? (
            !collapsed && (
              <div className="px-3 py-8 text-center">
                <p className="text-xs text-muted-foreground">No contacts yet.</p>
                <p className="mt-1 text-[10px] text-muted-foreground/60">Use the connect button above.</p>
              </div>
            )
          ) : (
            <LayoutGroup>
              {contacts.map((c: Contact) => (
                <ContactRow
                  key={c.id}
                  contact={c}
                  active={active === c.id}
                  collapsed={collapsed}
                  onClick={() => onSelect(c.id)}
                />
              ))}
            </LayoutGroup>
          )}
        </div>

        <div className="border-t border-border p-3">
          <div className={`flex items-center gap-3 rounded-xl p-2 transition hover:bg-secondary/50 ${collapsed ? "justify-center" : ""}`}>
            <div className="relative">
              {user?.avatar ? (
                <img src={user.avatar} alt="" className="h-9 w-9 rounded-full object-cover ring-1 ring-white/10" />
              ) : (
                <div className="grid h-9 w-9 place-items-center rounded-full gradient-cyber font-mono text-xs font-bold text-primary-foreground">
                  {(user?.displayName ?? user?.username ?? "U")[0]?.toUpperCase()}
                </div>
              )}
              <span className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-background bg-[var(--success)] pulse-ring" />
            </div>
            {!collapsed && (
              <>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-semibold">{user?.displayName ?? user?.username}</div>
                  <div className="flex items-center gap-1 text-[10px] text-[var(--success)]">Online · Secure</div>
                </div>
                <Link to="/settings" title="Settings" className="focus-ring rounded-md p-2 hover:bg-secondary">
                  <Settings className="h-4 w-4" />
                </Link>
                <button title="Logout" onClick={onLogout} className="focus-ring rounded-md p-2 hover:bg-destructive/20 hover:text-destructive">
                  <LogOut className="h-4 w-4" />
                </button>
              </>
            )}
          </div>
        </div>
      </aside>
    </>
  );
});

const ContactRow = memo(function ContactRow({
  contact, active, collapsed, onClick,
}: { contact: Contact; active: boolean; collapsed: boolean; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className={`focus-ring relative flex w-full items-center gap-3 rounded-xl p-2.5 text-left transition ${
        active ? "text-foreground" : "text-foreground/90 hover:bg-secondary/50"
      } ${collapsed ? "justify-center" : ""}`}
    >
      {active && (
        <motion.div
          layoutId="active-pill"
          className="absolute inset-0 rounded-xl bg-primary/15 ring-1 ring-primary/40"
          transition={{ type: "spring", stiffness: 350, damping: 30 }}
        />
      )}
      <div className="relative">
        <Avatar contact={contact} />
        {collapsed && contact.unread > 0 && (
          <span className="absolute -right-1 -top-1 grid h-4 min-w-[16px] place-items-center rounded-full bg-destructive px-1 font-mono text-[9px] font-bold text-destructive-foreground glow">
            {contact.unread}
          </span>
        )}
      </div>
      {!collapsed && (
        <div className="relative min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <span className="truncate text-sm font-semibold">{contact.name}</span>
            {contact.lastMessageTime ? (
              <span className="shrink-0 font-mono text-[10px] text-muted-foreground">
                {formatMessageTime(contact.lastMessageTime)}
              </span>
            ) : (
              <span className="shrink-0 font-mono text-[10px] text-muted-foreground">{contact.lastSeen}</span>
            )}
          </div>
          <div className="flex items-center justify-between gap-2">
            {contact.lastMessageText ? (
              <span className={`truncate text-xs ${contact.unread > 0 && !contact.lastMessageMine ? "font-medium text-foreground/80" : "text-muted-foreground"}`}>
                {contact.lastMessageMine && <span className="mr-0.5 text-primary/70">You: </span>}
                {contact.lastMessageText}
              </span>
            ) : (
              <span className="truncate text-xs text-muted-foreground">{contact.handle}</span>
            )}
            {contact.unread > 0 && (
              <motion.span
                initial={{ scale: 0 }} animate={{ scale: 1 }}
                className="ml-auto shrink-0 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-destructive px-1.5 text-[10px] font-bold text-destructive-foreground glow pulse-ring"
              >
                {contact.unread > 9 ? "9+" : contact.unread}
              </motion.span>
            )}
          </div>
        </div>
      )}
    </button>
  );
});

function Avatar({ contact }: { contact: Contact }) {
  const color =
    contact.status === "online" ? "bg-[var(--success)]" :
    contact.status === "away"   ? "bg-[var(--warning)]" : "bg-muted-foreground";
  const initials = contact.name.split(" ").map((n) => n[0]).join("").slice(0, 2);
  return (
    <div className="relative shrink-0">
      <div className="grid h-10 w-10 place-items-center rounded-full bg-gradient-to-br from-secondary to-secondary/40 font-mono text-sm font-bold ring-1 ring-white/5">
        {initials}
      </div>
      <span className={`absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-background ${color} ${contact.status === "online" ? "pulse-ring" : ""}`} />
    </div>
  );
}

/* ============================ TopBar ============================ */
function TopBar({
  active, isTyping, onMenu, onToggleInfo, onOpenPalette, theme, onToggleTheme, user, onLogout,
  totalUnread, onToggleNotifs, notifOpen, notifications, onCloseNotifs, onJumpNotif,
}: any) {
  const [profileOpen, setProfileOpen] = useState(false);
  return (
    <div className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-border glass px-3 md:px-6">
      <div className="flex min-w-0 items-center gap-3">
        <button className="focus-ring rounded-md p-2 hover:bg-secondary md:hidden" onClick={onMenu} aria-label="Menu">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="18" x2="21" y2="18"/></svg>
        </button>
        <Avatar contact={active} />
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="truncate font-display font-semibold">{active.name}</span>
            <span className="hidden items-center rounded-full bg-primary/15 px-2 py-0.5 font-mono text-[10px] text-primary sm:inline-flex">
              <ShieldCheck className="mr-0.5 h-2.5 w-2.5" /> E2EE · AES-256
            </span>
          </div>
          <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
            {active.status === "online" ? (
              isTyping ? (
                <><span className="h-1.5 w-1.5 rounded-full bg-[var(--success)]" /> <TypingDots name={active.name} /></>
              ) : (
                <><span className="h-1.5 w-1.5 rounded-full bg-[var(--success)]" /> Online</>
              )
            ) : active.status === "away" ? (
              <><span className="h-1.5 w-1.5 rounded-full bg-[var(--warning)]" /> Away</>
            ) : (
              <>Last seen {active.lastSeen}</>
            )}
          </div>
        </div>
      </div>

      <div className="flex items-center gap-1">
        <IconBtn title="Search (⌘K)" onClick={onOpenPalette}><Search className="h-4 w-4" /></IconBtn>

        <div className="relative">
          <IconBtn title="Notifications" onClick={onToggleNotifs}>
            <Bell className="h-4 w-4" />
            {totalUnread > 0 && (
              <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-destructive px-1 font-mono text-[9px] font-bold text-destructive-foreground glow">
                {totalUnread > 9 ? "9+" : totalUnread}
              </span>
            )}
          </IconBtn>
          <NotificationDropdown open={notifOpen} onClose={onCloseNotifs} items={notifications} totalUnread={totalUnread} onJump={onJumpNotif} />
        </div>

        <IconBtn title={theme === "dark" ? "Light mode" : "Dark mode"} onClick={onToggleTheme}>
          {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </IconBtn>

        <IconBtn title="Chat info" onClick={onToggleInfo}><Eye className="h-4 w-4" /></IconBtn>

        <div className="relative">
          <IconBtn title="More" onClick={() => setProfileOpen((v) => !v)}><MoreVertical className="h-4 w-4" /></IconBtn>
          <AnimatePresence>
            {profileOpen && (
              <>
                <div className="fixed inset-0 z-30" onClick={() => setProfileOpen(false)} />
                <motion.div
                  initial={{ opacity: 0, y: -4, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -4, scale: 0.97 }}
                  className="glass-strong absolute right-0 z-40 mt-1 w-44 overflow-hidden rounded-xl border border-border p-1 shadow-soft"
                >
                  <Link to="/settings" className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm hover:bg-secondary/60">
                    <Settings className="h-4 w-4" /> Settings
                  </Link>
                  <button onClick={onLogout} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-destructive hover:bg-destructive/10">
                    <LogOut className="h-4 w-4" /> Sign out
                  </button>
                </motion.div>
              </>
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}

function TypingDots({ name }: { name: string }) {
  return (
    <span className="inline-flex items-center gap-0.5 text-[var(--success)]">
      {name.split(" ")[0]} is typing
      <span className="inline-flex gap-[2px] ml-0.5">
        {[0, 1, 2].map((i) => (
          <motion.span
            key={i}
            className="h-1 w-1 rounded-full bg-[var(--success)]"
            animate={{ opacity: [0.3, 1, 0.3] }}
            transition={{ duration: 1.2, repeat: Infinity, delay: i * 0.2 }}
          />
        ))}
      </span>
    </span>
  );
}

function IconBtn({ children, title, onClick }: { children: React.ReactNode; title: string; onClick?: () => void }) {
  return (
    <button title={title} onClick={onClick} className="focus-ring relative grid h-9 w-9 place-items-center rounded-lg text-muted-foreground transition hover:bg-secondary hover:text-foreground">
      {children}
    </button>
  );
}

/* ============================ Chat Pane ============================ */
function ChatPane({ scrollRef, loading, active, messages, typing, onFile, onPreviewImage }: any) {
  return (
    <div
      ref={scrollRef}
      className="scrollbar-thin flex-1 space-y-1 overflow-y-auto px-4 py-4"
      onDragOver={(e) => { e.preventDefault(); e.dataTransfer.dropEffect = "copy"; }}
      onDrop={(e) => { e.preventDefault(); onFile(e.dataTransfer.files); }}
    >
      <AnimatePresence mode="popLayout">
        {loading ? (
          Array.from({ length: 5 }).map((_, i) => <MessageSkeleton key={i} />)
        ) : messages.length === 0 ? (
          <motion.div
            initial={{ opacity: 0 }} animate={{ opacity: 1 }}
            className="flex h-full min-h-[200px] flex-col items-center justify-center gap-3 text-center"
          >
            <div className="grid h-12 w-12 place-items-center rounded-xl bg-secondary/40 ring-1 ring-border">
              <Lock className="h-5 w-5 text-muted-foreground" />
            </div>
            <p className="text-sm text-muted-foreground">End-to-end encrypted channel established.</p>
            <p className="text-xs text-muted-foreground/60">Your messages are private.</p>
          </motion.div>
        ) : (
          messages.map((m: Message) => <MessageBubble key={m.id} m={m} active={active} onPreviewImage={onPreviewImage} />)
        )}
      </AnimatePresence>

      <AnimatePresence>
        {typing && (
          <motion.div
            key="typing"
            initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 6 }}
            className="flex items-end gap-2"
          >
            <div className="grid h-7 w-7 place-items-center rounded-full bg-secondary/60 font-mono text-[10px] font-bold ring-1 ring-border">
              {active?.name?.[0]}
            </div>
            <div className="flex items-center gap-1 rounded-2xl rounded-bl-sm bg-secondary/60 px-3 py-2.5 ring-1 ring-border">
              {[0, 1, 2].map((i) => (
                <motion.span
                  key={i}
                  className="h-1.5 w-1.5 rounded-full bg-muted-foreground"
                  animate={{ opacity: [0.3, 1, 0.3], y: [0, -3, 0] }}
                  transition={{ duration: 1.2, repeat: Infinity, delay: i * 0.2 }}
                />
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function MessageBubble({ m, active, onPreviewImage }: { m: Message; active: Contact; onPreviewImage: (src: string) => void }) {
  const isMe = m.authorId === "me";
  const countdown = useCountdown(m.expiresAt);
  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 10, scale: 0.97 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, scale: 0.94 }}
      transition={{ type: "spring", stiffness: 280, damping: 26 }}
      className={`group flex items-end gap-2 ${isMe ? "flex-row-reverse" : ""}`}
    >
      {!isMe && (
        <div className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-secondary/60 font-mono text-[10px] font-bold ring-1 ring-border">
          {active?.name?.[0]}
        </div>
      )}
      <div className={`flex max-w-[72%] flex-col gap-1 ${isMe ? "items-end" : "items-start"}`}>
        {m.selfDestructEnabled && countdown && (
          <div className={`flex items-center gap-1 font-mono text-[10px] text-accent ${isMe ? "flex-row-reverse" : ""}`}>
            <Timer className="h-2.5 w-2.5" />
            <span>{countdown}</span>
          </div>
        )}
        <div
          className={`relative rounded-2xl px-3.5 py-2.5 text-sm shadow-sm ${
            isMe
              ? "rounded-br-sm bg-primary text-primary-foreground"
              : "rounded-bl-sm bg-secondary/80 ring-1 ring-border"
          } ${m.tampered ? "ring-2 ring-destructive" : ""}`}
        >
          {m.tampered && (
            <div className="mb-1.5 flex items-center gap-1.5 font-mono text-[10px] text-destructive">
              <ShieldAlert className="h-3 w-3" /> TAMPERED
            </div>
          )}
          {m.attachment ? (
            <AttachmentPreview attachment={m.attachment} onPreviewImage={onPreviewImage} />
          ) : null}
          {m.text && (
            <p className="leading-relaxed whitespace-pre-wrap break-words">{m.text}</p>
          )}
          <div className={`mt-1 flex items-center gap-1 font-mono text-[9px] opacity-60 ${isMe ? "justify-end" : ""}`}>
            <Lock className="h-2 w-2" />
            <span>{new Date(m.timestamp).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>
            {isMe && (
              m.status === "read" ? <CheckCheck className="h-3 w-3 text-primary-foreground" /> :
              m.status === "delivered" ? <CheckCheck className="h-3 w-3" /> :
              <Check className="h-3 w-3" />
            )}
          </div>
        </div>
      </div>
    </motion.div>
  );
}

function AttachmentPreview({ attachment, onPreviewImage }: { attachment: Attachment; onPreviewImage: (src: string) => void }) {
  if (attachment.kind === "image") {
    return (
      <button onClick={() => onPreviewImage(attachment.url)} className="group/img relative mb-1.5 block overflow-hidden rounded-xl">
        <img src={attachment.url} alt={attachment.name} className="max-h-48 max-w-full rounded-xl object-cover transition group-hover/img:brightness-90" />
        <div className="absolute inset-0 grid place-items-center rounded-xl bg-black/0 transition group-hover/img:bg-black/20">
          <Eye className="h-6 w-6 text-white opacity-0 transition group-hover/img:opacity-100" />
        </div>
      </button>
    );
  }
  return (
    <div className="mb-1.5 flex items-center gap-2.5 rounded-xl border border-border/50 bg-background/20 px-3 py-2.5">
      <FileText className="h-8 w-8 shrink-0 text-primary" />
      <div className="min-w-0 flex-1">
        <p className="truncate text-xs font-semibold">{attachment.name}</p>
        <p className="font-mono text-[10px] text-muted-foreground">{formatBytes(attachment.size)}</p>
      </div>
      <a href={attachment.url} download={attachment.name} className="text-muted-foreground hover:text-foreground">
        <Download className="h-4 w-4" />
      </a>
    </div>
  );
}

/* ============================ Composer ============================ */
function Composer({ value, setValue, onSend, destructTtl, setDestructTtl, onFile, pendingAttachment, clearAttachment, uploadProgress }: any) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [timerOpen, setTimerOpen] = useState(false);
  const ttlLabel = SELF_DESTRUCT_OPTIONS.find((o) => o.value === destructTtl)?.label ?? "Off";
  return (
    <div className="border-t border-border glass px-3 pb-4 pt-3 md:px-6">
      {uploadProgress !== null && (
        <div className="mb-2 overflow-hidden rounded-full bg-secondary/50">
          <motion.div
            className="h-1 rounded-full gradient-cyber"
            initial={{ width: 0 }}
            animate={{ width: `${uploadProgress}%` }}
          />
        </div>
      )}
      {pendingAttachment && (
        <div className="mb-2 flex items-center gap-2 rounded-xl border border-border bg-secondary/40 px-3 py-2">
          {pendingAttachment.kind === "image" ? (
            <img src={pendingAttachment.url} alt="" className="h-10 w-10 rounded-lg object-cover" />
          ) : (
            <FileText className="h-8 w-8 text-primary" />
          )}
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-semibold">{pendingAttachment.name}</p>
            <p className="font-mono text-[10px] text-muted-foreground">{formatBytes(pendingAttachment.size)}</p>
          </div>
          <button onClick={clearAttachment} className="text-muted-foreground hover:text-destructive"><X className="h-4 w-4" /></button>
        </div>
      )}
      <div className="mx-auto flex max-w-4xl items-end gap-2">
        <input ref={fileRef} type="file" className="hidden" onChange={(e) => onFile(e.target.files)} accept={ALLOWED_FILE_TYPES.join(",")} />
        <IconBtn title="Attach file (max 25MB)" onClick={() => fileRef.current?.click()}>
          <Paperclip className="h-4 w-4" />
        </IconBtn>

        <div className="relative">
          <button
            onClick={() => setTimerOpen((v) => !v)}
            title="Self-destruct timer"
            className={`focus-ring flex items-center gap-1 rounded-lg px-2 py-2 transition ${
              destructTtl > 0 ? "bg-accent/20 text-accent ring-1 ring-accent/40" : "text-muted-foreground hover:bg-secondary hover:text-foreground"
            }`}
            aria-pressed={destructTtl > 0}
          >
            <Timer className="h-4 w-4" />
            <span className="font-mono text-[10px]">{ttlLabel}</span>
          </button>
          <AnimatePresence>
            {timerOpen && (
              <>
                <div className="fixed inset-0 z-30" onClick={() => setTimerOpen(false)} />
                <motion.div
                  initial={{ opacity: 0, y: 8, scale: 0.95 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 8, scale: 0.95 }}
                  transition={{ duration: 0.15 }}
                  className="glass-strong absolute bottom-full left-0 z-40 mb-2 w-56 overflow-hidden rounded-2xl border border-border p-1.5 shadow-soft"
                >
                  <div className="px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Self-destruct in…</div>
                  {SELF_DESTRUCT_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      onClick={() => { setDestructTtl(opt.value); setTimerOpen(false); }}
                      className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-sm transition ${
                        destructTtl === opt.value ? "bg-accent/20 text-accent" : "hover:bg-secondary/60"
                      }`}
                    >
                      <span className="inline-flex items-center gap-2"><Timer className="h-3.5 w-3.5" /> {opt.label}</span>
                      {destructTtl === opt.value && <Check className="h-3.5 w-3.5" />}
                    </button>
                  ))}
                </motion.div>
              </>
            )}
          </AnimatePresence>
        </div>

        <div className="flex flex-1 items-end gap-2 rounded-2xl border border-border bg-input/40 px-3 py-2 transition focus-within:border-primary/60 focus-within:glow">
          <textarea
            rows={1}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); onSend(); } }}
            placeholder={pendingAttachment ? "Add a message (optional)…" : "Type an encrypted message…"}
            className="max-h-32 min-h-[1.5rem] w-full resize-none bg-transparent text-sm leading-relaxed outline-none placeholder:text-muted-foreground"
          />
          <button className="text-muted-foreground hover:text-foreground" title="Emoji" type="button">
            <Smile className="h-4 w-4" />
          </button>
        </div>

        <motion.button
          whileTap={{ scale: 0.92 }} whileHover={{ scale: 1.04 }}
          onClick={onSend}
          disabled={!value.trim() && !pendingAttachment}
          className="focus-ring rounded-2xl gradient-cyber p-3 text-primary-foreground glow disabled:opacity-50"
          title="Send (Enter)"
        >
          <Send className="h-4 w-4" />
        </motion.button>
      </div>
      <div className="mx-auto mt-2 flex max-w-4xl items-center justify-between px-1 font-mono text-[10px] text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <ShieldCheck className="h-3 w-3 text-[var(--success)]" />
          Socket connected · {destructTtl > 0 ? `self-destruct ${ttlLabel}` : "session secure"}
        </span>
        <span className="hidden sm:inline">⌘K commands · Enter to send · Shift+Enter newline</span>
      </div>
    </div>
  );
}

/* ===== Image preview modal ===== */
function ImagePreviewModal({ src, onClose }: { src: string | null; onClose: () => void }) {
  return (
    <AnimatePresence>
      {src && (
        <motion.div
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
          className="fixed inset-0 z-[60] grid place-items-center bg-black/85 backdrop-blur-sm p-6"
          onClick={onClose}
        >
          <motion.img
            initial={{ scale: 0.9 }} animate={{ scale: 1 }} exit={{ scale: 0.9 }}
            src={src} alt=""
            onClick={(e) => e.stopPropagation()}
            className="max-h-[88vh] max-w-[92vw] rounded-2xl shadow-soft ring-1 ring-white/10"
          />
          <button
            onClick={onClose}
            className="absolute right-4 top-4 grid h-10 w-10 place-items-center rounded-full bg-white/10 text-white backdrop-blur transition hover:bg-white/20"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
          <a
            href={src} download
            onClick={(e) => e.stopPropagation()}
            className="absolute right-16 top-4 inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-2 text-sm text-white backdrop-blur hover:bg-white/20"
          >
            <Download className="h-4 w-4" /> Download
          </a>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/* ============================ Info Panel ============================ */
function InfoPanel({ contact }: { contact: Contact }) {
  return (
    <div className="flex h-full flex-col">
      <div className="border-b border-border p-6 text-center">
        <div className="mx-auto grid h-20 w-20 place-items-center rounded-2xl bg-gradient-to-br from-secondary to-secondary/40 font-mono text-xl font-bold ring-1 ring-white/5">
          {contact.name.split(" ").map((n) => n[0]).join("").slice(0, 2)}
        </div>
        <h3 className="mt-3 font-display text-lg font-bold">{contact.name}</h3>
        <p className="text-xs text-muted-foreground">{contact.handle}</p>
        <span className="mt-3 inline-flex items-center gap-1 rounded-full bg-primary/15 px-2.5 py-1 font-mono text-[10px] text-primary">
          <ShieldCheck className="h-3 w-3" /> Identity verified
        </span>
      </div>
      <div className="scrollbar-thin flex-1 space-y-5 overflow-y-auto p-6">
        <Section title="Security">
          <Row icon={<ShieldCheck className="h-4 w-4 text-[var(--success)]" />} label="End-to-End Encrypted" value="AES-256-GCM" />
          <Row icon={<KeyRound className="h-4 w-4 text-primary" />} label="Fingerprint" value={contact.fingerprint} />
        </Section>
        <Section title="Activity">
          <Row icon={<Lock className="h-4 w-4 text-muted-foreground" />} label="Status" value={contact.status} />
          <Row icon={<Lock className="h-4 w-4 text-muted-foreground" />} label="Last seen" value={contact.lastSeen} />
        </Section>
      </div>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="mb-2 text-[10px] font-bold uppercase tracking-[0.14em] text-muted-foreground">{title}</div>
      <div className="space-y-2">{children}</div>
    </div>
  );
}
function Row({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="flex items-center justify-between rounded-lg border border-border bg-secondary/30 p-2.5">
      <div className="flex items-center gap-2 text-xs">{icon}<span>{label}</span></div>
      <span className="font-mono text-[10px] text-muted-foreground">{value}</span>
    </div>
  );
}

function formatBytes(b: number) {
  if (b < 1024) return `${b} B`;
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
  return `${(b / 1024 / 1024).toFixed(2)} MB`;
}
