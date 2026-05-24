import { useEffect } from "react";

export function useHotkeys(map: Record<string, (e: KeyboardEvent) => void>) {
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const isMod = e.metaKey || e.ctrlKey;
      const key = `${isMod ? "mod+" : ""}${e.key.toLowerCase()}`;
      const fn = map[key];
      if (fn) { e.preventDefault(); fn(e); }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [map]);
}
