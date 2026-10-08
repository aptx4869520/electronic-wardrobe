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
            { clipPath: "inset(0 0 12% 0)" },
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
      <figure className={styles.heroMedia} data-hero-media>
        <Image
          className={styles.heroImage}
          data-hero-image
          src="/editorial/quiet-store-hero.webp"
          alt="Quiet fashion interior with dark wood, limestone displays, concrete floor, neutral garments, and garden greenery"
          fill
          sizes="100vw"
          loading="eager"
          fetchPriority="high"
        />
        <div className={styles.heroShade} aria-hidden="true" />
      </figure>

      <div className={styles.heroCopy}>
        <p className={styles.eyebrow} data-hero-support>Electronic wardrobe / Personal archive</p>
        <h1 className={styles.heroTitle} id="hero-title">
          <span className={styles.titleLine}><span data-hero-title>A quiet space</span></span>
          <span className={styles.titleLine}><span data-hero-title>for what you wear.</span></span>
        </h1>
        <div className={styles.heroSummary}>
          <p data-hero-support>
            Keep the pieces you own in view, then compose from what is already yours.
          </p>
          <Link className={styles.primaryAction} href="/closet" data-hero-support>
            Enter the archive <span aria-hidden="true">↘</span>
          </Link>
        </div>
      </div>

      <div className={styles.heroIndex} data-hero-support>
        <p>Fig. 01</p>
        <p className={styles.heroCount}>
          {String(garmentCount).padStart(2, "0")} garments
          <span aria-hidden="true">·</span>
          {String(outfitCount).padStart(2, "0")} outfits
        </p>
        <Link href="#archive">Read the archive <span aria-hidden="true">↓</span></Link>
      </div>
    </section>
  );
}
