"use client";
import Link from "next/link";
import { useLocale } from "@/i18n/client";
import { photoToolWords } from "@/features/photo-tools/words";
import { assetWords } from "@/features/library-assets/words";
import type { LibrarySection } from "@/features/library-assets/types";
import { StudioModeIcon } from "@/features/model-studio/components/studio-mode-icon";
import { SceneIcon } from "./icons";
import { collectionWords } from "./words";
import { collectionHref, type MediaFilter } from "./types";
import { PhotoGalleryIcon } from "@/components/icons/action-icons";
import reveal from "@/components/reveal-label/reveal-label.module.css";
import { SinglePhotoIcon, MediaVideoIcon, ReferenceImageIcon, FolderIcon } from "./icons";
import styles from "./collections.module.css";
export function LibraryNav({media="photos",collections=false,section}:{readonly media?:MediaFilter;readonly collections?:boolean;readonly section?:LibrarySection}) {
 const locale=useLocale(),t=collectionWords(locale),tools=photoToolWords(locale),assets=assetWords(locale);
 return <div className={styles.navigation}>
  <nav className={styles.mediaTabs} aria-label={tools.media}><Link href={collections?collectionHref("photos"):"/photos"} className={reveal.reveal} aria-label={t.photos} aria-current={!section&&media==="photos"?"page":undefined}><SinglePhotoIcon/><span className={`${reveal.label} ${reveal.labelAfter}`}>{t.photos}</span></Link><Link href={collections?collectionHref("videos"):"/photos?view=videos"} className={reveal.reveal} aria-label={t.videos} aria-current={media==="videos"?"page":undefined}><MediaVideoIcon/><span className={`${reveal.label} ${reveal.labelAfter}`}>{t.videos}</span></Link>{(["models","scenes","references"] as const).map(value=><Link key={value} href={`/photos?view=${value}`} className={reveal.reveal} aria-label={assets[value]} aria-current={section===value?"page":undefined}>{value==="models"?<StudioModeIcon mode="photo"/>:value==="scenes"?<SceneIcon/>:<ReferenceImageIcon/>}<span className={`${reveal.label} ${reveal.labelAfter}`}>{assets[value]}</span></Link>)}</nav>
  <nav className={styles.viewTabs} aria-label={t.library}><Link href={section?`/photos?view=${section}`:media==="videos"?"/photos?view=videos":"/photos"} className={reveal.reveal} aria-label={t.library} aria-current={!collections?"page":undefined}><PhotoGalleryIcon/><span className={`${reveal.label} ${reveal.labelAfter}`}>{t.library}</span></Link><Link href={collectionHref(media)} className={reveal.reveal} aria-label={t.collections} aria-current={collections?"page":undefined}><FolderIcon/><span className={`${reveal.label} ${reveal.labelAfter}`}>{t.collections}</span></Link></nav>
 </div>;
}
