"use client";
import Link from "next/link";
import { useState } from "react";
import { useLocale, useMessages } from "@/i18n/client";
import { DownloadIcon, TrashIcon } from "@/components/icons/action-icons";
import { deleteSavedVideo } from "@/features/try-on/actions/look-video";
import type { SavedVideo } from "@/features/try-on/services/look-video-service";
import { photoToolWords } from "./words";
import { MediaMeta } from "@/features/try-on/components/media-meta";
import { LibraryHeader } from "@/features/media-collections/library-nav";
import { CollectionPicker } from "@/features/media-collections/collection-picker";
import { savedMediaUrl } from "@/features/media-collections/actions";
import styles from "@/features/try-on/components/saved-photos.module.css";
export function VideoLibrary({ videos: initial, embedded = false }: { readonly videos: readonly SavedVideo[]; readonly embedded?: boolean }) {
  const locale = useLocale(); const t = photoToolWords(locale); const words = useMessages().compose.savedPhotos;
  const [videos, setVideos] = useState(initial); const [confirm, setConfirm] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null); const [message, setMessage] = useState("");
  async function remove(id: string) { setBusy(id); try { if (!await deleteSavedVideo(id)) throw Error(); setVideos(old => old.filter(v => v.id !== id)); setConfirm(null); } catch { setMessage(t.unavailable); } finally { setBusy(null); } }
  async function download(id: string) {
    try { const fresh = await savedMediaUrl(id); if (!fresh) throw Error(); const response = await fetch(fresh); if (!response.ok) throw Error();
      const url = URL.createObjectURL(await response.blob()); const link = document.createElement("a"); link.href = url; link.download = "ordrobe-video.mp4"; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch { setMessage(t.unavailable); }
  }
  return <div className={embedded ? styles.embedded : styles.page}>{!embedded ? <LibraryHeader media="videos" /> : null}
    {message ? <p className={styles.error} role="alert">{message}</p> : null}
    {videos.length ? <ul className={styles.grid}>{videos.map(video => <li key={video.id} className={styles.card}>
      <video className={styles.videoThumb} src={video.videoUrl} controls playsInline preload="metadata" />
      <MediaMeta createdAt={video.createdAt} note={video.size.replace("-", " · ")} question={t.confirmVideo} confirming={confirm === video.id}
        busy={busy === video.id} onDelete={() => void remove(video.id)} onKeep={() => setConfirm(null)}>
        <CollectionPicker mediaId={video.id} /><button type="button" aria-label={words.download} data-tip={words.download} onClick={() => void download(video.id)}><DownloadIcon /></button><button type="button" aria-label={words.delete} data-tip={words.delete} onClick={() => setConfirm(video.id)}><TrashIcon /></button>
      </MediaMeta>
    </li>)}</ul> : <div className={styles.empty}><p>{t.emptyVideos}</p><Link className={styles.start} href="/model?tool=generate">{t.tools}</Link></div>}
  </div>;
}
