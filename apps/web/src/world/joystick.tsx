/* eslint-disable react-hooks/immutability -- per-frame game state lives in refs passed down by design; re-rendering at 60 fps would be the bug. */
"use client";
import { useRef, useState, type PointerEvent, type RefObject } from "react";
import type { Input } from "./input";

const REACH = 48;

export function Joystick({ input, side = "left" }: { input: RefObject<Input>; side?: "left" | "right" }) {
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const pointer = useRef<number | null>(null);

  function move(e: PointerEvent<HTMLDivElement>) {
    if (pointer.current !== e.pointerId) return;
    const box = e.currentTarget.getBoundingClientRect();
    let x = (e.clientX - box.left - box.width / 2) / REACH;
    let y = (e.clientY - box.top - box.height / 2) / REACH;
    const length = Math.hypot(x, y);
    if (length > 1) { x /= length; y /= length; }
    input.current.stick = length < 0.15 ? { x: 0, y: 0 } : { x, y };
    setKnob({ x, y });
  }
  function end(e: PointerEvent) {
    if (pointer.current !== e.pointerId) return;
    pointer.current = null;
    input.current.stick = { x: 0, y: 0 };
    setKnob({ x: 0, y: 0 });
  }
  return (
    <div
      role="application" aria-label="Walking pad" data-testid="joystick"
      className={`absolute bottom-[calc(1.5rem+env(safe-area-inset-bottom))] ${side === "right" ? "right-6" : "left-6"} size-32 touch-none rounded-full border-2 border-white/70 bg-black/25`}
      onPointerDown={(e) => { if (pointer.current !== null) return; pointer.current = e.pointerId; try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* still works without capture */ } move(e); }}
      onPointerMove={move} onPointerUp={end} onPointerCancel={end} onLostPointerCapture={end}
    >
      <div className="pointer-events-none absolute top-1/2 left-1/2 size-14 rounded-full bg-white/85"
        style={{ transform: `translate(calc(-50% + ${knob.x * REACH}px), calc(-50% + ${knob.y * REACH}px))` }} />
    </div>
  );
}
