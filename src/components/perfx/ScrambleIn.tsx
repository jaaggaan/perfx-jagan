"use client";

import { useEffect, useState } from "react";

export const SCRAMBLE_CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!@#$%^&*()_+~|}{[]:;?><";
const rnd = () => SCRAMBLE_CHARS[Math.floor(Math.random() * SCRAMBLE_CHARS.length)];

/** Entrance reveal: characters resolve left to right at 0.5 per frame (25ms frames). */
export default function ScrambleIn({ text, delay, triggered, speed = 0.5 }: { text: string; delay: number; triggered: boolean; speed?: number }) {
  const [out, setOut] = useState<string | null>(null);

  useEffect(() => {
    if (!triggered) return;
    let interval: ReturnType<typeof setInterval> | undefined;
    const start = setTimeout(() => {
      let cursor = 0;
      interval = setInterval(() => {
        cursor += speed;
        const reveal = Math.floor(cursor);
        if (reveal >= text.length) {
          clearInterval(interval);
          setOut(text);
          return;
        }
        let s = "";
        for (let i = 0; i < text.length; i++) {
          const ch = text[i];
          if (ch === " ") s += " ";
          else if (i < reveal) s += ch;
          else if (i <= reveal + 3) s += rnd(); // a few characters ahead of the cursor
          // beyond that: empty
        }
        setOut(s);
      }, 25);
    }, delay);
    return () => {
      clearTimeout(start);
      if (interval) clearInterval(interval);
    };
  }, [triggered, delay, text, speed]);

  if (!triggered || out === null) return <>&nbsp;</>;
  return <>{out}</>;
}
