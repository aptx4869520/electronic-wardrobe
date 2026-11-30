export type StudioTarget = "mannequin" | "photo" | "generate";
export function studioTarget(params: Pick<URLSearchParams,"get">): StudioTarget {
  return params.get("tool")==="generate" ? "generate" : params.get("photo") ? "photo" : "mannequin";
}
// A cached/offscreen studio must never rewrite another page's URL.
export function studioModeHref(current: string,basePath: string,target: StudioTarget): string|null {
  const url=new URL(current),base=new URL(basePath,url);
  if(url.pathname!==base.pathname)return null;
  if(target==="generate"){url.searchParams.set("tool","generate");url.searchParams.delete("photo");}
  else if(target==="photo"){url.searchParams.delete("action");url.searchParams.delete("tool");if(!url.searchParams.get("photo"))url.searchParams.set("photo","new");}
  else {url.searchParams.delete("action");url.searchParams.delete("tool");url.searchParams.delete("photo");}
  return `${url.pathname}${url.search}${url.hash}`;
}
export function studioLookHref(current: string,basePath: string,lookId: string): string|null {
  const url=new URL(current),base=new URL(basePath,url);
  if(url.pathname!==base.pathname||studioTarget(url.searchParams)!=="mannequin")return null;
  url.searchParams.set("look",lookId);url.searchParams.delete("body");
  const next=`${url.pathname}${url.search}${url.hash}`;
  return next===`${new URL(current).pathname}${new URL(current).search}${new URL(current).hash}`?null:next;
}
