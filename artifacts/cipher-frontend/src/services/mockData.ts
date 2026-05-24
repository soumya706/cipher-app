export interface Contact {
  id: string;
  name: string;
  handle: string;
  status: "online" | "offline" | "away";
  lastSeen: string;
  unread: number;
  fingerprint: string;
  userId?: string;
  lastMessageText?: string;
  lastMessageTime?: number;
  lastMessageMine?: boolean;
}

export type AttachmentKind = "image" | "file";
export interface Attachment {
  kind: AttachmentKind;
  name: string;
  size: number;
  mime: string;
  url: string;
}

export interface Message {
  id: string;
  chatId: string;
  authorId: string;
  text?: string;
  timestamp: number;
  status: "sent" | "delivered" | "read";
  encrypted: boolean;
  tampered?: boolean;
  isRead?: boolean;
  readAt?: number;
  attachment?: Attachment;
  selfDestructEnabled?: boolean;
  selfDestructIn?: number;
  expiresAt?: number;
}

export const SELF_DESTRUCT_OPTIONS = [
  { value: 0,     label: "Off" },
  { value: 10,    label: "10s" },
  { value: 30,    label: "30s" },
  { value: 60,    label: "1m" },
  { value: 300,   label: "5m" },
  { value: 3600,  label: "1h" },
  { value: 86400, label: "24h" },
] as const;

export const CONTACTS: Contact[] = [];
export const SEED_MESSAGES: Record<string, Message[]> = {};
