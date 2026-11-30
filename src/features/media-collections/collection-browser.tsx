"use client";
import Link from "next/link";
import { useEffect,useRef,useState,type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useLocale } from "@/i18n/client";
import { CloseIcon,TrashIcon } from "@/components/icons/action-icons";
import { createCollection,renameCollection,deleteCollection } from "./actions";
import { collectionHref,type MediaCollection,type MediaFilter } from "./types";
import { collectionWords } from "./words";
import { FolderIcon,PlusIcon,PencilIcon } from "./icons";
import { LibraryNav } from "./library-nav";
import styles from "./collections.module.css";
import reveal from "@/components/reveal-label/reveal-label.module.css";
export function CollectionBrowser({collections,selected=null,media,children}:{readonly collections:readonly MediaCollection[]|null;readonly selected?:MediaCollection|null;readonly media:MediaFilter;readonly children?:ReactNode}) {
 const router=useRouter(),t=collectionWords(useLocale()),dialog=useRef<HTMLDialogElement>(null);
 const [mode,setMode]=useState<"create"|"rename"|"delete"|null>(null),[name,setName]=useState(""),[busy,setBusy]=useState(false),[error,setError]=useState("");
 useEffect(()=>{const box=dialog.current;if(mode)box?.showModal();return()=>box?.close();},[mode]);
 function edit(mode:"create"|"rename"|"delete"){setName(selected?.name??"");setError("");setMode(mode);}
 async function save(){setBusy(true);setError("");try{const result=mode==="create"?await createCollection(name):mode==="rename"&&selected?await renameCollection(selected.id,name):selected?await deleteCollection(selected.id):null;
 if(!result?.ok){setError(result&&!result.ok?result.message:t.unavailable);return;}setMode(null);if(mode==="delete")router.push(collectionHref(media));router.refresh();}catch{setError(t.unavailable);}finally{setBusy(false);}}
 return <div className={styles.page}><header className={styles.head}><h1>{t.collections}</h1><LibraryNav media={media} collections/></header>
 {collections===null?<p role="alert" className={styles.error}>{t.unavailable}</p>:selected?<>
 <Link className={styles.back} href={collectionHref(media)}>← {t.back}</Link>
 <div className={styles.collectionHead}><div><h2>{selected.name}</h2><p className={styles.hint}>{t.counts(selected.photoCount,selected.videoCount)}</p></div><div className={styles.actions}>
 <button className={`${styles.icon} ${reveal.reveal}`} type="button" onClick={()=>edit("rename")} aria-label={t.rename}><PencilIcon/><span className={reveal.label}>{t.rename}</span></button>
 <button className={`${styles.icon} ${reveal.reveal}`} type="button" onClick={()=>edit("delete")} aria-label={t.remove}><TrashIcon/><span className={reveal.label}>{t.remove}</span></button></div></div>
 <nav className={styles.mediaTabs} aria-label={selected.name}>{(["all","photos","videos"] as const).map(value=><Link key={value} href={collectionHref(value,selected.id)} aria-current={media===value?"page":undefined}>{t[value]}</Link>)}</nav>
 {children}
 {selected.mediaIds.length===0?<div className={styles.empty}><p>{t.emptyItems}</p><p>{t.hint}</p></div>:media==="photos"&&!selected.photoCount||media==="videos"&&!selected.videoCount?<p className={styles.empty}>{t.emptyFilter}</p>:null}
 </>:<ul className={styles.grid}><li><button type="button" className={styles.newCard} onClick={()=>edit("create")}><span className={styles.plus}><PlusIcon/></span><span>{t.new}</span></button></li>{collections.map(c=><li key={c.id}><Link className={styles.card} href={collectionHref(media,c.id)}><span className={styles.folder}><FolderIcon/></span><strong>{c.name}</strong><span className={styles.hint}>{t.counts(c.photoCount,c.videoCount)}</span></Link></li>)}</ul>}
 <dialog ref={dialog} className={styles.dialog} aria-label={mode==="delete"?t.remove:mode==="rename"?t.rename:t.new} onCancel={()=>{if(!busy)setMode(null);}} onClick={e=>{if(e.target===e.currentTarget&&!busy)setMode(null);}}>
 <header className={styles.dialogHead}><h2>{mode==="delete"?t.remove:mode==="rename"?t.rename:t.new}</h2><button className={styles.icon} type="button" disabled={busy} aria-label={t.cancel} onClick={()=>setMode(null)}><CloseIcon/></button></header>
 <form className={styles.form} onSubmit={e=>{e.preventDefault();void save();}}>{mode==="delete"?<p>{t.confirm}</p>:<label>{t.name}<input autoComplete="off" value={name} onChange={e=>setName(e.target.value)} maxLength={60} required disabled={busy}/></label>}
 {error?<p className={styles.error} role="alert">{error}</p>:null}<div className={styles.formActions}><button className={styles.textButton} type="button" disabled={busy} onClick={()=>setMode(null)}>{t.cancel}</button><button className={styles.submit} type="submit" disabled={busy||mode!=="delete"&&!name.trim()}>{mode==="delete"?t.confirmRemove:t.save}</button></div></form>
 </dialog></div>;
}
