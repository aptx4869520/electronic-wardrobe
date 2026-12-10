"use client";
import { useEffect,useRef,useState } from "react";
import { createPortal } from "react-dom";
import { useLocale } from "@/i18n/client";
import { PhotoGalleryIcon,CloseIcon } from "@/components/icons/action-icons";
import reveal from "@/components/reveal-label/reveal-label.module.css";
import { listLibraryAssets } from "./actions";
import { assetWords } from "./words";
import type { AssetKind,LibraryAsset } from "./types";
import styles from "./library-assets.module.css";
export function assetLabel(asset:LibraryAsset,t:ReturnType<typeof assetWords>){return asset.builtIn?t[asset.id.slice(7) as keyof typeof t]??t.scene:t[asset.kind];}
// The window sits at the end of the page, not inside the form that opens it: a form's own picture sizes
// used to reach in and shrink these (owner, 2026-12-10).
export function LibraryPicker({kinds,onSelect,disabled=false,label}:{readonly kinds:readonly AssetKind[];readonly onSelect:(asset:LibraryAsset)=>void;readonly disabled?:boolean;readonly label?:string}){
 const t=assetWords(useLocale()),dialog=useRef<HTMLDialogElement>(null),[assets,setAssets]=useState<readonly LibraryAsset[]|null>(null),[loading,setLoading]=useState(false),[failed,setFailed]=useState(false),[opened,setOpened]=useState(false);
 useEffect(()=>{if(opened)dialog.current?.showModal();},[opened]);
 async function open(){if(opened)return;setOpened(true);setLoading(true);setFailed(false);const result=await listLibraryAssets(kinds);setAssets(result);setFailed(result===null);setLoading(false);}
 return <><button type="button" className={`${styles.button} ${reveal.reveal}`} aria-label={label??t.choose} disabled={disabled} onClick={()=>void open()}><PhotoGalleryIcon/><span className={`${reveal.label} ${reveal.labelAfter}`}>{label??t.choose}</span></button>
 {opened?createPortal(<dialog ref={dialog} className={styles.dialog} onClose={()=>setOpened(false)} onClick={event=>{event.stopPropagation();if(event.target===dialog.current)dialog.current.close();}}><div className={styles.head}><h2>{label??t.choose}</h2><button type="button" className={styles.button} aria-label={t.close} onClick={()=>dialog.current?.close()}><CloseIcon/></button></div>
 {loading||(assets===null&&!failed)?<p className={styles.note}>{t.loading}</p>:failed||!assets?<p className={styles.note} role="alert">{t.unavailable}</p>:assets.length?<div className={styles.grid}>{assets.map(asset=><button key={asset.id} type="button" className={styles.pickImage} aria-label={assetLabel(asset,t)} onClick={()=>{onSelect(asset);dialog.current?.close();}}>
 {/* eslint-disable-next-line @next/next/no-img-element */}
 <img className={styles.image} src={asset.imageUrl} alt={assetLabel(asset,t)}/><span className={styles.pickName}>{assetLabel(asset,t)}</span></button>)}</div>:<p className={styles.note}>{t.empty}</p>}
 </dialog>,document.body):null}</>;
}
