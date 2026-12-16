"use client";

import { useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import { chatgptLink, claudeCodeCommand, claudeLink, GO_MAX, goPrompt } from "@/lib/go";
import { CopyButton } from "./copy-button";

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

const EXAMPLES = [
  "Get my first 100 paying customers for my app",
  "Research the best way to trade memecoins, then paper-trade it for a week",
  "Do the marketing for my launch on X, LinkedIn and Reddit",
];

export function GoComposer({ examples = EXAMPLES, label }: { examples?: readonly string[]; label?: string } = {}) {
  const id = useId();
  const [goal, setGoal] = useState("");
  const [interim, setInterim] = useState("");
  const [listening, setListening] = useState(false);
  // Unknown while rendering on the server; the browser answers once on the client.
  const voice = useSyncExternalStore(
    noSubscribe,
    () => (recognitionClass() ? "yes" : "no"),
    () => "unknown",
  );
  const [error, setError] = useState<string | null>(null);
  const recognition = useRef<Recognition | null>(null);

  useEffect(() => () => recognition.current?.stop(), []);

  function toggleVoice() {
    if (listening) {
      recognition.current?.stop();
      return;
    }
    const Class = recognitionClass();
    if (!Class) return;
    const rec = new Class();
    rec.continuous = true;
    rec.interimResults = true;
    rec.lang = navigator.language || "en-US";
    rec.onresult = (event) => {
      let heard = "";
      let finished = "";
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const result = event.results[i];
        if (result.isFinal) finished += result[0].transcript;
        else heard += result[0].transcript;
      }
      if (finished) setGoal((current) => `${current}${current && !current.endsWith(" ") ? " " : ""}${finished.trim()}`.slice(0, GO_MAX));
      setInterim(heard);
    };
    rec.onerror = (event) => {
      setError(
        event.error === "not-allowed" || event.error === "service-not-allowed"
          ? "This browser is not allowed to use the microphone. Allow it for this site in the browser's settings, then press Speak again."
          : event.error === "no-speech"
            ? "Nothing was heard. Press Speak and say your goal."
            : "Voice input stopped. Press Speak to try again, or type your goal.",
      );
    };
    rec.onend = () => {
      setListening(false);
      setInterim("");
    };
    setError(null);
    recognition.current = rec;
    rec.start();
    setListening(true);
  }

  const ready = goal.trim().length >= 3;
  const prompt = goPrompt(goal);

  return (
    <div className="card p-5 sm:p-6">
      <label htmlFor={id} className="font-heading text-xl tracking-tight">
        {label ?? "What do you want done?"}
      </label>
      <p className="mt-1 text-sm text-muted">Say it or type it. Tact turns it into a plan your agent runs until it is done.</p>
      <textarea
        id={id}
        rows={4}
        maxLength={GO_MAX}
        value={listening && interim ? `${goal}${goal ? " " : ""}${interim}` : goal}
        onChange={(event) => setGoal(event.target.value)}
        placeholder={examples[0]}
        className="mt-4 w-full resize-y rounded-md border border-line bg-background px-3 py-3 text-base leading-relaxed outline-none focus-visible:ring-2 focus-visible:ring-accent"
      />
      <div className="mt-3 flex flex-wrap items-center gap-3">
        {voice === "yes" ? (
          <button type="button" onClick={toggleVoice} aria-pressed={listening} className={listening ? "btn-primary" : "btn-ghost"}>
            {listening ? "Stop listening" : "Speak"}
          </button>
        ) : null}
        {voice === "no" ? <p className="text-sm text-muted">Voice input needs Chrome, Edge or Safari. Typing works everywhere.</p> : null}
        <p className="text-sm text-muted" aria-live="polite">
          {listening ? "Listening. Speak your goal, then press Stop listening." : ""}
        </p>
      </div>
      {error ? (
        <p role="alert" className="mt-3 text-sm text-warning">
          {error}
        </p>
      ) : null}

      <div className="mt-6 border-t border-line/40 pt-5">
        <p className="text-sm font-medium">Run it where you already work</p>
        <div className="mt-3 flex flex-wrap gap-3">
          <a
            href={ready ? claudeLink(prompt) : undefined}
            aria-disabled={!ready}
            target="_blank"
            rel="noopener noreferrer"
            className={`btn-primary ${ready ? "" : "pointer-events-none opacity-50"}`}
          >
            Run in Claude
          </a>
          <a
            href={ready ? chatgptLink(prompt) : undefined}
            aria-disabled={!ready}
            target="_blank"
            rel="noopener noreferrer"
            className={`btn-ghost ${ready ? "" : "pointer-events-none opacity-50"}`}
          >
            Run in ChatGPT
          </a>
          <CopyButton value={ready ? claudeCodeCommand(prompt) : ""} label="Copy for Claude Code" className="btn-ghost" />
        </div>
        <p className="mt-3 text-xs text-muted">
          Tact has to be connected in that app first. Your words go only to the app you pick; voice is turned into text by your browser.
        </p>
      </div>

      <div className="mt-6">
        <p className="text-sm text-muted">Try one:</p>
        <ul className="mt-2 flex flex-wrap gap-2">
          {examples.map((example) => (
            <li key={example}>
              <button type="button" onClick={() => setGoal(example)} className="rounded-full border border-line px-3 py-1.5 text-sm text-muted transition hover:text-ink">
                {example}
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
