import { motion } from "framer-motion";
import { LogoMark } from "../components/Logo";

export default function About() {
  return (
    <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="mx-auto max-w-xl space-y-6 text-center">
      <div className="flex justify-center pt-6"><LogoMark size={88} /></div>
      <h1 className="font-display text-4xl font-extrabold">PORTit</h1>
      <p className="muted leading-relaxed">PORTit is a smart local transportation and logistics platform designed to simplify everyday transportation and delivery requirements.</p>
      <p className="muted leading-relaxed">Our mission is to make local transportation smarter, faster, more accessible and more convenient.</p>
      <div className="card p-6">
        <div className="muted text-xs uppercase tracking-wide">Founder</div>
        <div className="font-display mt-1 text-2xl font-extrabold">Adriel Disny</div>
        <p className="muted mt-3 text-sm">Designed and developed by Adriel Disny – Founder of TACHDRIEL.</p>
      </div>
      <p className="muted text-xs">Launching in Ernakulam District, Kerala.</p>
    </motion.div>
  );
}
