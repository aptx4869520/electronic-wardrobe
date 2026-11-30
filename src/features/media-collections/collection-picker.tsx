"use client";
import { useEffect,useRef,useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { useLocale } from "@/i18n/client";
import { CloseIcon } from "@/components/icons/action-icons";
import { createCollection,listCollections,setCollectionItem } from "./actions";
import type { MediaCollection } from "./types";
import { collectionWords } from "./words";
import { FolderIcon,PlusIcon } from "./icons";
import styles from "./collections.module.css";
import reveal from "@/components/reveal-label/reveal-label.module.css";
export function CollectionPicker({mediaId,onChange}:{readonly mediaId:string;readonly onChange?:()=>void}) {
 const t=collectionWords(useLocale()),router=useRouter(),dialog=useRef<HTMLDialogElement>(null);
 const [open,setOpen]=useState(false),[lists,setLists]=useState<readonly MediaCollection[]|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(""),[name,setName]=useState("");
 useEffect(()=>{if(!open)return;let live=true;const box=dialog.current;box?.showModal();void listCollections().then(rows=>{if(live){setLists(rows);if(rows===null)setError(t.unavailable);}});return()=>{live=false;box?.close();};},[open,t.unavailable]);
 function close(){setOpen(false);router.refresh();onChange?.();}
 async function toggle(id:string,on:boolean){setBusy(true);setError("");try{const result=await setCollectionItem(id,mediaId,on);if(!result.ok){setError(result.message);return;}setLists(old=>old?.map(l=>l.id!==id?l:{...l,mediaIds:on?[...l.mediaIds,mediaId]:l.mediaIds.filter(i=>i!==mediaId)})??null);}catch{setError(t.unavailable);}finally{setBusy(false);}}
 async function create(){setBusy(true);setError("");try{const result=await createCollection(name);if(!result.ok){setError(result.message);return;}setName("");setLists(await listCollections());}catch{setError(t.unavailable);}finally{setBusy(false);}}
 return <><button type="button" aria-label={t.add} data-tip={t.add} onClick={()=>{setError("");setLists(null);setOpen(true);}}><FolderIcon/></button>
 {open ? createPortal(<dialog ref={dialog} className={styles.dialog} aria-label={t.add} onCancel={event=>{if(busy)event.preventDefault();else close();}} onClick={e=>{if(e.target===e.currentTarget&&!busy)close();}}>
  <header className={styles.dialogHead}><h2>{t.add}</h2><button type="button" className={styles.icon} aria-label={t.done} disabled={busy} onClick={close}><CloseIcon/></button></header>
  {error?<p role="alert" className={styles.error}>{error}</p>:null}
  {lists===null?!error?<p role="status">…</p>:null:lists.length?<ul className={styles.pickList}>{lists.map(l=><li key={l.id}><label><input type="checkbox" checked={l.mediaIds.includes(mediaId)} disabled={busy} onChange={e=>void toggle(l.id,e.target.checked)}/><FolderIcon/><span>{l.name}</span></label></li>)}</ul>:<p className={styles.hint}>{t.empty}</p>}
  <form className={styles.createRow} onSubmit={e=>{e.preventDefault();void create();}}><input aria-label={t.name} placeholder={t.name} value={name} maxLength={60} required disabled={busy} onChange={e=>setName(e.target.value)}/><button className={`${styles.icon} ${reveal.reveal}`} type="submit" disabled={busy||!name.trim()} aria-label={t.new}><PlusIcon/><span className={reveal.label}>{t.new}</span></button></form>
 </dialog>, document.body) : null}</>;
}
