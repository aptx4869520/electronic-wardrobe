"use client";

import Image from "next/image";
import Link from "next/link";
import { useLayoutEffect, useRef } from "react";
import { gsap } from "gsap";
import { MOTION } from "@/lib/config/motion";
import styles from "@/features/landing/components/landing.module.css";

interface LandingHeroProps {
  readonly garmentCount: number;
  readonly outfitCount: number;
}

export function LandingHero({ garmentCount, outfitCount }: LandingHeroProps) {
  const root = useRef<HTMLElement>(null);

  useLayoutEffect(() => {
    const media = gsap.matchMedia();

    media.add("(prefers-reduced-motion: no-preference)", () => {
      const context = gsap.context(() => {
        const timeline = gsap.timeline({ defaults: { ease: "power3.out" } });

        timeline
          .fromTo(
            "[data-hero-media]",
            { clipPath: "inset(0 0 100% 0)" },
            { clipPath: "inset(0 0 0% 0)", duration: MOTION.duration.hero },
          )
          .fromTo(
            "[data-hero-image]",
            { scale: MOTION.scale.mediaReveal },
            { scale: 1, duration: MOTION.duration.hero },
            "<",
          )
          .fromTo(
            "[data-hero-title]",
            { yPercent: 110 },
            {
              yPercent: 0,
              duration: MOTION.duration.section,
              stagger: MOTION.stagger.text,
            },
            "<+0.12",
          )
          .fromTo(
            "[data-hero-support]",
            { autoAlpha: 0, y: MOTION.distance.sm },
            {
              autoAlpha: 1,
              y: 0,
              duration: MOTION.duration.state,
              stagger: MOTION.stagger.cards,
            },
            "-=0.28",
          );
      }, root);

      return () => context.revert();
    });

    return () => media.revert();
  }, []);

  return (
    <section className={styles.hero} ref={root} aria-labelledby="hero-title">
      <div className={styles.heroCopy}>
        <p className={styles.eyebrow} data-hero-support>A personal fashion archive</p>
        <h1 className={styles.heroTitle} id="hero-title">
          <span className={styles.titleLine}><span data-hero-title>Your wardrobe,</span></span>
          <span className={styles.titleLine}><span data-hero-title>composed.</span></span>
        </h1>
        <div className={styles.heroSummary}>
          <p data-hero-support>
            See what you own. Build what you wear. Keep personal style in one quiet,
            considered place.
          </p>
          <Link className={styles.primaryAction} href="#archive" data-hero-support>
            Enter the archive <span aria-hidden="true">↓</span>
          </Link>
        </div>
        <p className={styles.heroCount} data-hero-support>
          {String(garmentCount).padStart(2, "0")} garments
          <span aria-hidden="true">·</span>
          {String(outfitCount).padStart(2, "0")} outfits
        </p>
      </div>

      <figure className={styles.heroMedia} data-hero-media>
        <Image
          className={styles.heroImage}
          data-hero-image
          src="/editorial/wardrobe-hero.jpg"
          alt="Black wool coat, white poplin shirt, and charcoal pleated garment on a steel clothing rail"
          width={1122}
          height={1402}
          sizes="(max-width: 820px) 100vw, 43vw"
          loading="eager"
          fetchPriority="high"
        />
        <figcaption>
          Archive study 001 <span>Monochrome essentials</span>
        </figcaption>
      </figure>
    </section>
  );
}
