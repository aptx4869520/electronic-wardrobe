"use client";
import { useEffect } from "react";
// Native focus can return to an icon after a pointer-closed dialog. That must not pin hover text open.
// Keep keyboard focus and semantics intact; only the text's reveal follows the last input method.
export function RevealInputModality() {
 useEffect(()=>{
  const pointer=()=>{if(document.documentElement.dataset.revealInput!=="pointer")document.documentElement.dataset.revealInput="pointer";};
  const move=(event:PointerEvent)=>{if(event.pointerType==="mouse"||event.pointerType==="pen")pointer();};
  const keyboard=(event:KeyboardEvent)=>{if(!["Shift","Control","Alt","Meta"].includes(event.key))document.documentElement.dataset.revealInput="keyboard";};
  document.addEventListener("pointerdown",pointer,true);document.addEventListener("pointermove",move,true);document.addEventListener("keydown",keyboard,true);
  return()=>{document.removeEventListener("pointerdown",pointer,true);document.removeEventListener("pointermove",move,true);document.removeEventListener("keydown",keyboard,true);delete document.documentElement.dataset.revealInput;};
 },[]);
 return null;
}
