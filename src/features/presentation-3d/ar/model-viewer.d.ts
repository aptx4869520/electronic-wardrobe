// The <model-viewer> custom element (Google, Apache-2.0), loaded on demand from
// /vendor/model-viewer (ADR 0042). Only the attributes this app uses are typed.
import type { DetailedHTMLProps, HTMLAttributes } from "react";

interface ModelViewerAttributes extends HTMLAttributes<HTMLElement> {
  src?: string;
  alt?: string;
  ar?: boolean | "";
  "ar-modes"?: string;
  "ar-scale"?: string;
  "camera-controls"?: boolean | "";
  "auto-rotate"?: boolean | "";
  "shadow-intensity"?: string;
  "environment-image"?: string;
  exposure?: string;
}

declare module "react" {
  namespace JSX {
    interface IntrinsicElements {
      "model-viewer": DetailedHTMLProps<ModelViewerAttributes, HTMLElement>;
    }
  }
}
