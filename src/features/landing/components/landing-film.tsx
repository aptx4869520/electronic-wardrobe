"use client";

import { useEffect, useRef, useState } from "react";
import styles from "@/features/landing/components/landing.module.css";
import { MOTION } from "@/lib/config/motion";

type FilmState = "idle" | "playing" | "ended";

// The title film is a pre-rendered Remotion video (source in /video). It plays once when
// the section is in view, pauses off-screen, and never autoplays under reduced motion.
export function LandingFilm() {
  const sectionRef = useRef<HTMLElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [state, setState] = useState<FilmState>("idle");

  useEffect(() => {
    const section = sectionRef.current;
    const video = videoRef.current;
    if (!section || !video) return;

    let hasAutoplayed = false;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          if (!hasAutoplayed) {
            hasAutoplayed = true;
            void video.play().catch(() => setState("idle"));
          } else if (video.dataset.resume === "true") {
            void video.play().catch(() => undefined);
          }
          video.dataset.resume = "false";
        } else if (!video.paused) {
          video.dataset.resume = "true";
          video.pause();
        }
      },
      { threshold: MOTION.film.visibleThreshold },
    );

    observer.observe(section);
    return () => observer.disconnect();
  }, []);

  const play = () => {
    const video = videoRef.current;
    if (!video) return;
    if (video.ended) video.currentTime = 0;
    void video.play().catch(() => setState("idle"));
  };

  return (
    <section ref={sectionRef} className={styles.film} id="film" aria-labelledby="film-title">
      <figure className={styles.filmFrame}>
        <video
          ref={videoRef}
          className={styles.filmVideo}
          muted
          playsInline
          preload="none"
          poster="/video/machiya-film-poster.webp"
          aria-describedby="film-title"
          onPlay={() => setState("playing")}
          onPause={(event) => {
            if (!event.currentTarget.ended) setState("idle");
          }}
          onEnded={() => setState("ended")}
        >
          <source src="/video/machiya-film.webm" type="video/webm" />
          <source src="/video/machiya-film.mp4" type="video/mp4" />
        </video>
        <figcaption id="film-title" className={styles.filmCaption}>
          The camera moves through a quiet Kyoto-style shop to a monitor, and the shop is drawn into
          its screen in an empty white room. On the screen ten archive pieces fill the grid, then three
          of them compose the Evening Column: your wardrobe, composed.
        </figcaption>
        {state !== "playing" && (
          <button type="button" className={styles.filmControl} onClick={play}>
            {state === "ended" ? "Replay" : "Play film"}
          </button>
        )}
      </figure>
    </section>
  );
}
