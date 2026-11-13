"use client";

import { useEffect, useState } from "react";
import { BODY_MODEL_ASSET } from "@/features/try-on/body/body-templates";
import { parseBodyModel, type BodyModel } from "@/features/try-on/body/body-model";

// The body sliders' model (ADR 0054), fetched the first time the sliders open and kept for the visit.
let loading: Promise<BodyModel> | null = null;

function load(): Promise<BodyModel> {
  loading ??= fetch(`/body/${BODY_MODEL_ASSET}`)
    .then((response) => {
      if (!response.ok) throw new Error(`Body model: ${response.status}`);
      return response.arrayBuffer();
    })
    .then(parseBodyModel)
    .catch((error: unknown) => {
      loading = null; // tried again next time
      throw error;
    });
  return loading;
}

export function useBodyModel(): { readonly model: BodyModel | null; readonly failed: boolean } {
  const [state, setState] = useState<{ model: BodyModel | null; failed: boolean }>({ model: null, failed: false });
  useEffect(() => {
    let live = true;
    load().then(
      (model) => live && setState({ model, failed: false }),
      () => live && setState({ model: null, failed: true }),
    );
    return () => {
      live = false;
    };
  }, []);
  return state;
}
