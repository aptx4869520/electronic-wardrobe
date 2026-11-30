import { BRIGHT_STUDIO, STUDIOS, isStudioId } from "@/features/try-on/services/studio-background-ids";
import { studioReference } from "@/features/try-on/services/studio-backgrounds";
import { whiteStudioReference } from "@/features/try-on/services/white-studio-reference";
export async function builtinScene(id:string):Promise<{bytes:Uint8Array;words:string}|null>{
 if(!id.startsWith("studio:"))return null;const name=id.slice(7);
 if(name==="bright")return {bytes:await studioReference("bright"),words:BRIGHT_STUDIO.words};
 if(!isStudioId(name))return null;return {bytes:name==="soft-white"?await whiteStudioReference():await studioReference(name),words:STUDIOS[name].words||"a soft white seamless studio"};
}
