"use client";

import { motion } from "framer-motion";

/** Three bars that become an X (top and bottom) with the middle bar fading out. Spring 300/20. */
export default function SquashHamburger({ open, mobile }: { open: boolean; mobile: boolean }) {
  const w = mobile ? 15 : 18;
  const h = mobile ? 10 : 12;
  const bar = mobile ? 1.2 : 1.5;
  const spring = { type: "spring" as const, stiffness: 300, damping: 20 };
  const mid = (h - bar) / 2;
  const bottom = h - bar;
  return (
    <div className="relative" style={{ width: w, height: h }}>
      <motion.span
        className="absolute left-0 right-0 bg-white"
        style={{ height: bar, top: 0 }}
        animate={open ? { rotate: 45, y: mid, } : { rotate: 0, y: 0 }}
        transition={spring}
      />
      <motion.span
        className="absolute left-0 right-0 bg-white"
        style={{ height: bar, top: mid }}
        animate={open ? { opacity: 0, scale: 0 } : { opacity: 1, scale: 1 }}
        transition={spring}
      />
      <motion.span
        className="absolute left-0 right-0 bg-white"
        style={{ height: bar, top: bottom }}
        animate={open ? { rotate: -45, y: -mid } : { rotate: 0, y: 0 }}
        transition={spring}
      />
    </div>
  );
}
