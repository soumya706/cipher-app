import { motion } from "framer-motion";

export function GoogleButton({
  label = "Continue with Google",
  loading = false,
  onClick,
  disabled = false,
}: {
  label?: string;
  loading?: boolean;
  onClick: () => void;
  disabled?: boolean;
}) {
  const isDisabled = loading || disabled;

  return (
    <div className="relative group">
      <motion.button
        type="button"
        whileTap={isDisabled ? undefined : { scale: 0.98 }}
        onClick={isDisabled ? undefined : onClick}
        disabled={isDisabled}
        className="focus-ring flex w-full items-center justify-center gap-2.5 rounded-lg border border-border bg-input/40 px-4 py-2.5 text-sm font-medium transition hover:border-primary/40 hover:bg-input/60 disabled:opacity-50 disabled:cursor-not-allowed"
      >
        <GoogleMark />
        <span>{loading ? "Contacting Google…" : label}</span>
      </motion.button>
      {disabled && (
        <div className="pointer-events-none absolute inset-x-0 -bottom-7 flex justify-center opacity-0 group-hover:opacity-100 transition-opacity">
          <span className="rounded bg-popover border border-border px-2 py-1 text-[10px] text-muted-foreground whitespace-nowrap shadow">
            Google sign-in is not configured for this deployment
          </span>
        </div>
      )}
    </div>
  );
}

function GoogleMark() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden>
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.4 29.3 35.5 24 35.5c-6.3 0-11.5-5.2-11.5-11.5S17.7 12.5 24 12.5c2.9 0 5.6 1.1 7.6 2.9l5.7-5.7C33.7 6.5 29.1 4.5 24 4.5 13.2 4.5 4.5 13.2 4.5 24S13.2 43.5 24 43.5 43.5 34.8 43.5 24c0-1.2-.1-2.4-.4-3.5z"/>
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.5 19 12.5 24 12.5c2.9 0 5.6 1.1 7.6 2.9l5.7-5.7C33.7 6.5 29.1 4.5 24 4.5 16.4 4.5 9.9 8.7 6.3 14.7z"/>
      <path fill="#4CAF50" d="M24 43.5c5 0 9.5-1.9 12.9-5l-6-4.9c-2 1.4-4.4 2.3-6.9 2.3-5.3 0-9.6-3.1-11.3-7.5l-6.6 5.1C9.7 39.2 16.3 43.5 24 43.5z"/>
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.3-2.4 4.3-4.4 5.6l6 4.9c-.4.4 6.6-4.8 6.6-14.5 0-1.2-.1-2.4-.5-3.5z"/>
    </svg>
  );
}
