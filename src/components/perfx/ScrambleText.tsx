"use client";

import { useEffect, useState } from "react";
import { SCRAMBLE_CHARS } from "./ScrambleIn";

const rnd = () => SCRAMBLE_CHARS[Math.floor(Math.random() * SCRAMBLE_CHARS.length)];

/** Hover scramble: everything scrambles, then reveals left to right at 4 frames per character. */
export default function ScrambleText({ text, isHovered, className }: { text: string; isHovered: boolean; className?: string }) {
  const [out, setOut] = useState(text);

  useEffect(() => {
    if (!isHovered) {
      setOut(text);
      return;
    }
    let frame = 0;
    const interval = setInterval(() => {
      frame++;
      const reveal = Math.floor(frame / 4);
      if (reveal >= text.length) {
        setOut(text);
        clearInterval(interval);
        return;
      }
      setOut(text.split("").map((ch, i) => (ch === " " ? " " : i < reveal ? ch : rnd())).join(""));
    }, 25);
    return () => clearInterval(interval);
  }, [isHovered, text]);

  return <span className={className}>{out}</span>;
}
