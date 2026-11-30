"use client";
import Link from "next/link";
import { useRef,useState } from "react";
import { useRouter } from "next/navigation";
import { useLocale } from "@/i18n/client";
import { LibraryNav } from "@/features/media-collections/library-nav";
import { PhotoUploadIcon,CloseIcon,OpenIcon } from "@/components/icons/action-icons";
import { preparePhoto } from "@/features/media/client/prepare-photo";
import { SavedPhotos } from "@/features/try-on/components/saved-photos";
import type { SavedPhoto } from "@/features/try-on/photo-try-on-types";
import reveal from "@/components/reveal-label/reveal-label.module.css";
import { assetWords } from "./words";
import { assetLabel } from "./library-picker";
import { keepLibraryAsset,removeLibraryAsset } from "./actions";
import type { LibrarySection,LibraryAsset,AssetUploadKind } from "./types";
import styles from "./library-assets.module.css";
export function AssetLibrary({section,assets:initial,models=[],openId=null,pro=null}:{readonly section:LibrarySection;readonly assets:readonly LibraryAsset[];readonly models?:readonly SavedPhoto[];readonly openId?:string|null;readonly pro?:{readonly scenePoints:number|null}|null}){
 const t=assetWords(useLocale()),router=useRouter(),input=useRef<HTMLInputElement>(null),[assets,setAssets]=useState(initial),[kind,setKind]=useState<AssetUploadKind>(section==="scenes"?"scene":section==="models"?"model":"face"),[busy,setBusy]=useState(false),[message,setMessage]=useState("");
 async function upload(file:File){if(busy)return;setBusy(true);setMessage("");try{const blob=await preparePhoto(file,{background:"#ffffff"}),form=new FormData();form.set("kind",kind);form.set("photo",blob,"reference.jpg");const saved=await keepLibraryAsset(form);if(!saved)throw Error();setAssets(old=>[saved,...old.filter(a=>a.id!==saved.id)]);router.refresh();}catch{setMessage(t.unavailable);}finally{setBusy(false);}}
 async function remove(id:string){setBusy(true);if(await removeLibraryAsset(id))setAssets(old=>old.filter(a=>a.id!==id));else setMessage(t.unavailable);setBusy(false);}
 // On References the face / garment switch picks both what an upload becomes and which ones show (owner, 2026-11-30).
 const shown=assets.filter(a=>(section!=="models"||!models.some(m=>m.id===a.id))&&(section!=="references"||a.kind===kind));
 return <div className={styles.page}><h1>{t.title}</h1><LibraryNav section={section}/><div className={styles.bar}><p>{section==="models"?t.modelHint:section==="scenes"?t.sceneHint:t.referenceHint}</p>
 {section==="references"?(["face","garment"] as const).map(value=><button type="button" key={value} className={styles.button} aria-pressed={kind===value} onClick={()=>setKind(value)}>{t[value]}</button>):null}
 <button type="button" className={`${styles.button} ${reveal.reveal}`} aria-label={t.upload} disabled={busy||!pro} onClick={()=>input.current?.click()}><PhotoUploadIcon/><span className={`${reveal.label} ${reveal.labelAfter}`}>{t.upload}</span></button><input ref={input} type="file" hidden accept="image/jpeg,image/png,image/webp" onChange={event=>{const file=event.target.files?.[0];event.target.value="";if(file)void upload(file);}}/></div>
 {message?<p role="status">{message}</p>:null}
 <div className={styles.grid}>{shown.map(asset=><article key={asset.id} className={styles.card}>
 {/* eslint-disable-next-line @next/next/no-img-element */}
 <img className={styles.image} src={asset.imageUrl} alt={assetLabel(asset,t)}/><div className={styles.caption}><span>{assetLabel(asset,t)}{asset.builtIn?` · ${t.builtIn}`:""}</span><Link className={`${styles.button} ${reveal.reveal}`} href={section==="scenes"?`/model?tool=generate&action=model-create&background=${encodeURIComponent(asset.id)}`:section==="models"?`/model?photo=${encodeURIComponent(asset.id)}`:asset.kind==="face"?`/model?tool=generate&action=face-swap&reference=${encodeURIComponent(asset.id)}`:`/model?photo=new&product=${encodeURIComponent(asset.id)}`} aria-label={t.use}><OpenIcon/><span className={`${reveal.label} ${reveal.labelAfter}`}>{t.use}</span></Link>{!asset.builtIn?<button type="button" className={styles.button} aria-label={t.remove} disabled={busy} onClick={()=>void remove(asset.id)}><CloseIcon/></button>:null}</div></article>)}</div>
 {section==="models"&&models.length?<SavedPhotos key={models.map(p=>p.id).join("|")} photos={models} names={{}} openId={openId} pro={pro} embedded asModels/>:!shown.length?<p className={styles.note}>{t.empty}</p>:null}
 <p className={styles.note}>{t.uploadHint}</p></div>;
}
