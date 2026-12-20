"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";

/** The browser's own speech recognition (Chrome, Edge, Safari). Audio never reaches Tact. */
interface Recognition {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
}
type RecognitionClass = new () => Recognition;

function recognitionClass(): RecognitionClass | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: RecognitionClass; webkitSpeechRecognition?: RecognitionClass };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

const noSubscribe = () => () => {};

/** Keep partial recognition separate from the editable text. Never start a
 * microphone on mount and ignore late results after cancellation or navigation. */
export function Dictation({ onText, remaining }: { onText: (transcript: string) => void; remaining: number }) {
  const supported = useSyncExternalStore(noSubscribe, () => !!recognitionClass(), () => false);
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState("");
  const [error, setError] = useState("");
  const active = useRef<Recognition | null>(null);
  const deliver = useRef(onText);
  useEffect(() => { deliver.current = onText; }, [onText]);

  useEffect(() => {
    const stop = () => {
      const rec = active.current;
      active.current = null;
      if (rec) {
        rec.onend = rec.onerror = rec.onresult = null;
        rec.stop();
      }
    };
    const hide = () => {
      if (document.hidden) {
        stop();
        setListening(false);
        setInterim("");
      }
    };
    document.addEventListener("visibilitychange", hide);
    return () => { document.removeEventListener("visibilitychange", hide); stop(); };
  }, []);

  function toggle() {
    if (active.current) {
      active.current.stop();
      return;
    }
    const Class = recognitionClass();
    if (!Class) return;
    setError("");
    try {
      const rec = new Class();
      active.current = rec;
      rec.lang = navigator.language || "en-US";
      rec.continuous = true;
      rec.interimResults = true;
      let consumed = 0;
      let room = remaining;
      const end = () => {
        if (active.current !== rec) return;
        active.current = null;
        setListening(false);
        setInterim("");
      };
      rec.onresult = event => {
        if (active.current !== rec) return;
        const partial: string[] = [];
        for (let i = Math.max(consumed, event.resultIndex); i < event.results.length; i++) {
          const chunk = event.results[i];
          const text = chunk[0].transcript.trim();
          if (!chunk.isFinal) { partial.push(text); continue; }
          consumed = i + 1;
          if (!text) continue;
          if (text.length > room) {
            setError("This phrase exceeds the limit. Shorten the request and try again.");
            end();
            rec.stop();
            return;
          }
          deliver.current(text);
          room -= text.length + 1;
        }
        setInterim(partial.join(" "));
      };
      rec.onerror = event => {
        if (active.current !== rec) return;
        setError(["not-allowed", "service-not-allowed"].includes(event.error)
          ? "Microphone access is blocked. Check browser permissions or use keyboard dictation."
          : event.error === "no-speech" ? "No speech detected. Try again or type instead."
          : "Dictation stopped. Your typed text is still here.");
        end();
      };
      rec.onend = end;
      setListening(true);
      rec.start();
    } catch {
      active.current = null;
      setListening(false);
      setError("Could not start dictation. Use your keyboard microphone or type instead.");
    }
  }

  return (
    <div className="text-xs leading-relaxed text-muted">
      {supported ? (
        <div className="flex items-center gap-3">
          <button type="button" disabled={!listening && remaining < 1} onClick={toggle} aria-pressed={listening}
            className="inline-flex min-h-10 shrink-0 items-center gap-2 rounded-full border border-line/70 px-3 text-sm text-ink hover:border-accent aria-pressed:bg-accent aria-pressed:text-accent-ink">
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
              <rect x="9" y="2" width="6" height="13" rx="3"/><path d="M5 10v2a7 7 0 0 0 14 0v-2M12 19v3M8 22h8"/>
            </svg>
            {listening ? "Stop listening" : "Speak"}
          </button>
          <span>Voice may use your browser’s online speech service. Tact receives no audio.</span>
        </div>
      ) : <span>For voice input, use your keyboard’s dictation button.</span>}
      <p role="status" className="mt-1 break-words text-sm text-accent">{listening ? interim || "Listening…" : ""}</p>
      {error && <p role="alert" className="mt-2 text-sm text-warning">{error}</p>}
    </div>
  );
}
