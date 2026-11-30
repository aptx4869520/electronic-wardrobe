import {describe,it,expect} from "vitest";
import {studioLookHref,studioModeHref,studioTarget} from "./studio-navigation";
describe("studio URL state",()=>{
 it("never erases photo/tool selection during look synchronization",()=>{expect(studioLookHref("http://localhost/model?tool=generate&look=a","/model?","b")).toBeNull();expect(studioLookHref("http://localhost/model?photo=tryon_saved","/model?","b")).toBeNull();});
 it("keeps unrelated query/hash and avoids repeat history writes",()=>{expect(studioLookHref("http://localhost/model?from=library&body=old#sizes","/model?","a")).toBe("/model?from=library&look=a#sizes");expect(studioLookHref("http://localhost/model?look=a","/model?","a")).toBeNull();});
 it("cannot navigate away from another active page",()=>{expect(studioLookHref("http://localhost/photos","/model?","a")).toBeNull();expect(studioModeHref("http://localhost/closet","/model?","photo")).toBeNull();});
 it("stores each tab in URL so reload/back/forward restore it",()=>{for(const target of ["mannequin","photo","generate"] as const){const href=studioModeHref("http://localhost/model?look=a&tool=generate","/model?",target)!;expect(studioTarget(new URL(href,"http://localhost").searchParams)).toBe(target);expect(href).toContain("look=a");}});
 it("clears tool actions when switching to mannequin/photo and retains them within tools",()=>{for(const target of ["mannequin","photo"] as const) expect(studioModeHref("http://localhost/model?tool=generate&action=face-swap","/model?",target)).not.toContain("action=");expect(studioModeHref("http://localhost/model?tool=generate&action=packshot","/model?","generate")).toContain("action=packshot");});
});
