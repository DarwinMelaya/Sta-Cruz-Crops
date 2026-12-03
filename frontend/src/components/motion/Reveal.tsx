import type { ReactNode } from "react";
import { motion } from "motion/react";
import { EASE_OUT } from "../../lib/ease";


// Scroll reveal, once. Reduced motion is handled by <MotionConfig reducedMotion="user"> at the page root.
export const Reveal = ({ children, delay = 0, className }: { children: ReactNode; delay?: number; className?: string }) => (
  <motion.div
    className={className}
    initial={{ opacity: 0, y: 16 }}
    whileInView={{ opacity: 1, y: 0 }}
    viewport={{ once: true, margin: "-60px" }}
    transition={{ duration: 0.6, ease: EASE_OUT, delay }}
  >
    {children}
  </motion.div>
);
