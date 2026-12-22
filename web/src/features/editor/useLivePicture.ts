import { useCallback, useEffect, useState } from "react";
import { ApiError, getLiveFrame } from "@/app/api";
import { decodeFrame, type Picture } from "./picture";

/** Gentle on the Pi: about two pictures per second, fewer while there is none. */
const INTERVAL_MS = 500;
const RETRY_MS = 3000;

export interface LiveProblem {
  readonly text: string;
  readonly needsLogin: boolean;
}

/** Follows HyperHDR's picture while `active`. Pausing or hiding the tab stops all requests. */
export function useLivePicture(active: boolean) {
  const [picture, setPicture] = useState<Picture | null>(null);
  const [problem, setProblem] = useState<LiveProblem | null>(null);
  const [paused, setPaused] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!active || paused) return;
    const abort = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const load = async () => {
      let delay = INTERVAL_MS;
      if (!document.hidden) {
        try {
          const next = await decodeFrame(await getLiveFrame(abort.signal));
          if (abort.signal.aborted) return URL.revokeObjectURL(next.url);
          setPicture(next);
          setProblem(null);
        } catch (error) {
          if (abort.signal.aborted) return;
          const text = error instanceof Error ? error.message : "Das Live-Bild konnte nicht geladen werden.";
          const needsLogin = error instanceof ApiError && error.code === "login";
          setPicture(null);
          setProblem({ text, needsLogin });
          if (needsLogin) return;
          delay = RETRY_MS;
        }
      }
      timer = setTimeout(() => void load(), delay);
    };
    void load();
    return () => {
      abort.abort();
      clearTimeout(timer);
    };
  }, [active, paused, attempt]);

  useEffect(() => () => void (picture && URL.revokeObjectURL(picture.url)), [picture]);

  const retry = useCallback(() => {
    setProblem(null);
    setAttempt((count) => count + 1);
  }, []);
  return { picture, problem, paused, setPaused, retry };
}
