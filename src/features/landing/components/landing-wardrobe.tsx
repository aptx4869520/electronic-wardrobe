"use client";

import { motion, useInView, useScroll, useTransform } from "motion/react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useMemo, useRef } from "react";
import type { Garment } from "@/features/garments/types";
import { stagePiecesOf } from "@/features/model-studio/model-garments";
import type { ReliefSource } from "@/features/presentation-3d/relief/relief-source";
import { MOTION } from "@/lib/config/motion";
import styles from "@/features/landing/components/landing.module.css";

// Three.js loads only as the wardrobe comes near, never with the top of the home page.
const WardrobeRail = dynamic(() => import("@/features/landing/components/wardrobe-rail"), { ssr: false });

const RAIL = MOTION.wardrobe;
// Hung outermost first, as in a wardrobe: coats and jackets, tops, dresses, then trousers.
const HANGING_ORDER = ["outerwear", "tops", "dresses", "bottoms"] as const;

// The home page's walk through the wardrobe (ADR 0029): scrolling opens its doors, then carries
// the rail of demo garments past, each one a 3D relief turning to face you at the centre.
export function LandingWardrobe({ garments }: { readonly garments: readonly Garment[] }) {
  const section = useRef<HTMLElement>(null);
  const near = useInView(section, { once: true, margin: "100% 0px" });
  const { scrollYProgress } = useScroll({ target: section, offset: ["start start", "end end"] });

  const leftDoor = useTransform(scrollYProgress, [0, RAIL.doorsOpenBy], ["0%", "-101%"]);
  const rightDoor = useTransform(scrollYProgress, [0, RAIL.doorsOpenBy], ["0%", "101%"]);
  const openCaption = useTransform(scrollYProgress, [0, 0.06, 0.14], [1, 1, 0]);
  const railCaption = useTransform(scrollYProgress, [0.2, 0.28, 0.82, 0.9], [0, 1, 1, 0]);
  const endCaption = useTransform(scrollYProgress, [0.88, 0.95], [0, 1]);
  const endLift = useTransform(scrollYProgress, [0.88, 0.95], [MOTION.distance.sm, 0]);

  const hanging = useMemo(() => {
    const clothing = HANGING_ORDER.flatMap((category) => garments.filter((garment) => garment.category === category));
    const sources = stagePiecesOf(clothing, "").flatMap((piece) => (piece.model.kind === "relief" ? [piece.model.source] : []));
    return { sources, names: clothing.map((garment) => garment.name) } as { sources: ReliefSource[]; names: string[] };
  }, [garments]);

  return (
    <section ref={section} className={styles.wardrobe} id="wardrobe" aria-labelledby="wardrobe-title">
      <div className={styles.wardrobeStage}>
        <div className={styles.wardrobeInside}>
          {near ? (
            <WardrobeRail
              sources={hanging.sources}
              progress={scrollYProgress}
              label={`A wardrobe rail with ${hanging.names.join(", ")}`}
            />
          ) : null}
        </div>

        <motion.div className={`${styles.wardrobeDoor} ${styles.wardrobeDoorLeft}`} style={{ x: leftDoor }} aria-hidden="true">
          <span className={styles.wardrobeHandle} />
        </motion.div>
        <motion.div className={`${styles.wardrobeDoor} ${styles.wardrobeDoorRight}`} style={{ x: rightDoor }} aria-hidden="true">
          <span className={styles.wardrobeHandle} />
        </motion.div>

        <motion.div className={styles.wardrobeCaption} style={{ opacity: openCaption }}>
          <p className={styles.kicker}>Every piece, held in view.</p>
          <h2 id="wardrobe-title">Open the wardrobe.</h2>
        </motion.div>
        <motion.p className={styles.wardrobeNote} style={{ opacity: railCaption }}>
          Each piece is built in 3D from its own photos, front and back.
        </motion.p>
        <motion.div className={styles.wardrobeEnd} style={{ opacity: endCaption, y: endLift }}>
          <p>{hanging.names.length} pieces, ready to compose.</p>
          <Link href="/closet">Open the closet</Link>
        </motion.div>
      </div>
    </section>
  );
}
