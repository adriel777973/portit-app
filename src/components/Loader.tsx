import { motion } from "framer-motion";
import { LogoMark } from "./Logo";

export function SplashLoader({ label = "Loading PORTit" }: { label?: string }) {
  return (
    <div className="flex h-full min-h-screen flex-col items-center justify-center gap-5">
      <motion.div animate={{ scale: [1, 1.08, 1] }} transition={{ repeat: Infinity, duration: 1.4, ease: "easeInOut" }}>
        <LogoMark size={72} />
      </motion.div>
      <div className="muted text-sm">{label}…</div>
    </div>
  );
}
export function Spinner({ size = 18 }: { size?: number }) {
  return <span className="inline-block animate-spin rounded-full border-2 border-current border-t-transparent" style={{ width: size, height: size }} aria-label="Loading" />;
}
