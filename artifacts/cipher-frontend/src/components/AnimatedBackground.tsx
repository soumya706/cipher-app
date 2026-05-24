import { motion } from "framer-motion";

export function AnimatedBackground() {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
      <div className="absolute inset-0 grid-bg opacity-60" />
      <motion.div
        className="orb absolute -left-32 -top-32 h-[420px] w-[420px] rounded-full"
        style={{ background: "radial-gradient(circle, oklch(0.78 0.18 195 / 0.35), transparent 70%)" }}
      />
      <motion.div
        className="orb orb-2 absolute -bottom-40 -right-32 h-[520px] w-[520px] rounded-full"
        style={{ background: "radial-gradient(circle, oklch(0.62 0.23 285 / 0.35), transparent 70%)" }}
      />
      <motion.div
        className="orb absolute left-1/2 top-1/3 h-[300px] w-[300px] -translate-x-1/2 rounded-full opacity-60"
        style={{ background: "radial-gradient(circle, oklch(0.55 0.18 230 / 0.25), transparent 70%)" }}
      />
    </div>
  );
}
