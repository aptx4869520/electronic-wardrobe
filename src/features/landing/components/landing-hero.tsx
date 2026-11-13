"use client";

import Image from "next/image";
import Link from "next/link";
import { useLayoutEffect, useRef } from "react";
import { gsap } from "gsap";
import { ForwardIcon } from "@/components/icons/action-icons";
import { useAuthSession } from "@/features/auth/components/auth-session-provider";
import { MOTION } from "@/lib/config/motion";
import styles from "@/features/landing/components/landing.module.css";

export function LandingHero() {
  const root = useRef<HTMLElement>(null);
  // A signed-in member mostly comes for their closet (owner, 2026-10-27): the way in sits in the
  // hero, shown once the browser knows who is here, so a visitor never sees it flash.
  const { status } = useAuthSession();

  useLayoutEffect(() => {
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
        {status === "authenticated" ? (
          <Link className={styles.heroCta} href="/closet">
            Go to my closet
            <ForwardIcon />
          </Link>
        ) : null}
      </div>

      <div className={styles.heroIndex} data-hero-support>
        <Link href="#wardrobe" aria-label="Continue to the wardrobe">
          <span className={styles.scrollArrow} aria-hidden="true" />
        </Link>
      </div>
    </section>
  );
}
