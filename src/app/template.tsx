"use client";

import { motion } from "motion/react";
import type { ReactNode } from "react";
import { MOTION } from "@/lib/config/motion";

// Re-mounted on every page change: each page fades and rises in, so moving between Closet,
// Compose, Model and the rest reads as one continuous space. Query changes (a chosen look, an
// open garment) stay on the same page and do not replay it.
export default function PageTransition({ children }: { readonly children: ReactNode }) {
  return (
    <motion.div
      // Closet, Compose and Model give <main> a fixed height and fill it with height: 100%, so this
      // wrapper has to pass that height through.
      style={{ height: "100%" }}
      initial={{ opacity: 0, y: MOTION.distance.xs }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: MOTION.duration.state * 1.4, ease: MOTION.easing.enter }}
    >
      {children}
    </motion.div>
  );
}
