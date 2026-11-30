import type { StudioTarget } from "@/features/model-studio/studio-navigation";
// Different silhouettes distinguish a dress form, a person's photograph and editing instruments.
export function StudioModeIcon({mode}:{readonly mode:StudioTarget}) {
 return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
  {mode==="mannequin"?<><path d="M10 3h4l1 4 3 2-2 4 1 3H7l1-3-2-4 3-2 1-4Z"/><path d="M12 16v5M8 21h8M8 12h8"/></>
   :mode==="photo"?<><rect x="3" y="2.5" width="18" height="19" rx="3"/><circle cx="12" cy="8.5" r="3"/><path d="M7 18v-1a5 5 0 0 1 10 0v1"/></>
   :<><path d="m4 16 12-12 4 4L8 20H4v-4ZM14 6l4 4M4 4l3-1 14 14-4 4L3 7l1-3Z"/><path d="m8 6-2 2M12 10l-2 2M18 16l-2 2"/></>}
 </svg>;
}
