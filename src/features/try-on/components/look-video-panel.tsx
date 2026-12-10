"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { advanceLookVideo, lookVideoState, startLookVideo, type LookVideoState } from "@/features/try-on/actions/look-video";
import type { LookVideo, VideoSize } from "@/features/try-on/services/look-video-service";
import { useLocale, useMessages } from "@/i18n/client";
import { photoToolWords } from "@/features/photo-tools/words";
import bench from "@/features/photo-tools/studio-bench.module.css";
import { RunButton, StudioSide } from "@/features/photo-tools/studio-side";
import styles from "@/features/try-on/components/look-video-panel.module.css";

// Look videos under a photo try-on on the Photos page (ADR 0103): the sizes with their points (those of
// a higher pass marked and off), a video being made, and the finished ones to play in the photo's
// place. Clicks stay inside: the viewer around it closes on a click.
// `studio`: the Studio's right column instead; `needPhoto` points at the empty frame when there is no photo yet.
export function LookVideoPanel({ photoId, onPlay, studio = false, needPhoto }: { readonly photoId: string | null; readonly onPlay: (url: string | null) => void; readonly studio?: boolean; readonly needPhoto?: () => void }) {
  const words = photoToolWords(useLocale());
  const t = useMessages().compose.savedPhotos.video;
  const [state, setState] = useState<LookVideoState | null>(null);
  const [size, setSize] = useState<VideoSize | null>(null);
  const [making, setMaking] = useState<LookVideo | null>(null);
  const [message, setMessage] = useState("");
  const [short, setShort] = useState(false);

  useEffect(() => {
    let live = true;
    void lookVideoState(photoId).then((next) => {
      if (!live) return;
      setState(next);
      if (next.status === "ready") {
        setMaking(next.videos.find((video) => video.status === "processing") ?? null);
        setSize(next.choices.find((choice) => choice.allowed)?.size ?? null);
      }
    });
    return () => { live = false; };
  }, [photoId]);

  // A video being made is checked every five seconds while the photo is open.
  const makingId = making?.status === "processing" ? making.id : null;
  useEffect(() => {
    if (!makingId) return;
    const timer = setInterval(() => {
      void advanceLookVideo(makingId).then((next) => {
        if (!next || next.status === "processing") return;
        setMaking(null);
        if (next.status === "failed") { setMessage(t.failed); return; }
        setState((old) => old?.status === "ready" ? { ...old, videos: [next, ...old.videos.filter((video) => video.id !== next.id)] } : old);
        onPlay(next.videoUrl);
      });
    }, 5000);
    return () => clearInterval(timer);
  }, [makingId, onPlay, t.failed]);

  if (studio && state?.status !== "ready") return <StudioSide title={words.video} about={words.about.video} foot={<>
    {state ? <p role="alert">{t.unavailable}</p> : null}<RunButton label={t.make} disabled onClick={() => undefined} />
  </>} />;
  if (!state) return null;
  if (state.status !== "ready") return null;
  const choices = state.choices;
  const anyAllowed = state.choices.some((choice) => choice.allowed);
  const ready = state.videos.filter((video): video is Extract<LookVideo, { status: "ready" }> => video.status === "ready");
  const price = (points: number) => (state.charged ? t.points(points) : t.free);

  async function make() {
    if (!size || !photoId) return;
    setMessage(""); setShort(false);
    const result = await startLookVideo(photoId, size);
    if (result.status === "processing") setMaking(result);
    else if (result.status === "ready") { setState((old) => old?.status === "ready" ? { ...old, videos: [result, ...old.videos] } : old); onPlay(result.videoUrl); }
    else if (result.status === "points-short") { setMessage(t.short(result.cost, result.balance)); setShort(true); }
    else if (result.status === "failed") setMessage(t.failed);
    else setMessage(t.unavailable);
  }

  async function download(url: string) {
    try {
      const response = await fetch(url);
      if (!response.ok) throw new Error("unavailable");
      const local = URL.createObjectURL(await response.blob());
      const link = document.createElement("a"); link.href = local; link.download = t.file; link.click();
      setTimeout(() => URL.revokeObjectURL(local), 1000);
    } catch { setMessage(t.unavailable); }
  }

  if (studio) {
    const chosen = choices.find((choice) => choice.size === size);
    return <StudioSide title={words.video} about={words.about.video} foot={<>
      {message ? <p role="alert">{message}{short ? <> <Link href="/plans">{t.getPoints}</Link></> : null}</p> : null}
      {anyAllowed ? null : <p>{t.plusUp}</p>}
      <RunButton label={t.make} price={chosen ? price(chosen.points) : undefined} disabled={!size || !!making} onClick={() => { if (needPhoto) needPhoto(); else void make(); }} />
      <p className={bench.kept}>{words.keptIn}<Link href="/photos?view=videos">{words.library}</Link></p>
    </>}>
      {making ? <p role="status">{t.making}</p> : <div className={bench.lengths} role="radiogroup" aria-label={t.label}>
        {choices.map((choice) => <button key={choice.size} type="button" role="radio" aria-checked={size === choice.size} disabled={!choice.allowed} onClick={() => setSize(choice.size)}>
          {t.sizes[choice.size]}<small>{choice.allowed ? price(choice.points) : t.proOnly}</small>
        </button>)}
      </div>}
      {ready.length ? <div className={bench.made}>
        {ready.map((video) => <button key={video.id} type="button" onClick={() => onPlay(video.videoUrl)}>{t.play(t.sizes[video.size])}</button>)}
        <button type="button" onClick={() => onPlay(null)}>{t.showPhoto}</button>
      </div> : null}
    </StudioSide>;
  }

  return (
    <div className={styles.panel} onClick={(event) => event.stopPropagation()}>
      <p className={styles.label}>{t.label}{anyAllowed ? null : <span className={styles.tier}>{t.plusUp}</span>}</p>
      {ready.length ? (
        <div className={styles.row}>
          {ready.map((video) => (
            <span key={video.id} className={styles.played}>
              <button type="button" onClick={() => onPlay(video.videoUrl)}>{t.play(t.sizes[video.size])}</button>
              <button type="button" className={styles.quiet} onClick={() => void download(video.videoUrl)}>{t.download}</button>
            </span>
          ))}
          <button type="button" className={styles.quiet} onClick={() => onPlay(null)}>{t.showPhoto}</button>
        </div>
      ) : null}
      {making ? <p className={styles.note} role="status">{t.making}</p> : (
        <div className={styles.row}>
          <div className={styles.sizes} role="radiogroup" aria-label={t.label}>
            {choices.map((choice) => (
              <button key={choice.size} type="button" role="radio" aria-checked={size === choice.size} disabled={!choice.allowed}
                className={styles.size} onClick={() => setSize(choice.size)}>
                {t.sizes[choice.size]}
                <small>{choice.allowed ? price(choice.points) : t.proOnly}</small>
              </button>
            ))}
          </div>
          {anyAllowed ? <button type="button" className={styles.make} disabled={!size} onClick={() => void make()}>{t.make}</button> : null}
        </div>
      )}
      {message ? <p className={styles.note} role="alert">{message}{short ? <> <Link href="/plans">{t.getPoints}</Link></> : null}</p> : null}
    </div>
  );
}
