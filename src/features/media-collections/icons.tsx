export function FolderIcon() {return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 7V5a1 1 0 0 1 1-1h5l2 3h9a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V7Z"/><path d="M3 9h18"/></svg>;}
export function PlusIcon(){return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>;}
export function PencilIcon(){return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true"><path d="m4 16 12-12 4 4L8 20H4v-4Z"/><path d="m13 7 4 4"/></svg>;}

const LINE = {width:18,height:18,viewBox:"0 0 24 24",fill:"none",stroke:"currentColor",strokeWidth:1.5,strokeLinecap:"round",strokeLinejoin:"round","aria-hidden":true} as const;
export function SinglePhotoIcon(){return <svg {...LINE}><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8" cy="8" r="1.5"/><path d="m4 18 6-6 4 4 3-3 4 4"/></svg>;}
export function MediaVideoIcon(){return <svg {...LINE}><rect x="2.5" y="4.5" width="19" height="15" rx="3"/><path d="m10 8 6 4-6 4V8Z"/></svg>;}
export function PhotoToolsIcon(){return <svg {...LINE}><path d="M4 6h16M4 12h16M4 18h16"/><circle cx="8" cy="6" r="2" fill="var(--color-canvas)"/><circle cx="16" cy="12" r="2" fill="var(--color-canvas)"/><circle cx="10" cy="18" r="2" fill="var(--color-canvas)"/></svg>;}
export function CategoryIcon(){return <svg {...LINE}><path d="M3 4h18l-7 8v7l-4 2v-9L3 4Z"/></svg>;}
export function AllMediaIcon(){return <svg {...LINE}><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg>;}
export function SceneIcon(){return <svg {...LINE}><path d="M3 20h18M3 16l5-5 5 5 4-3 4 3M3 8V4h4M17 4h4v4"/><circle cx="14" cy="8" r="2"/></svg>;}

export function ReferenceImageIcon(){return <svg {...LINE}><path d="M6 4h12a2 2 0 0 1 2 2v14H4V6a2 2 0 0 1 2-2Z"/><path d="M9 3h6v4H9zM7 16l3-4 3 3 2-2 2 3"/><circle cx="16" cy="10" r="1"/></svg>;}
