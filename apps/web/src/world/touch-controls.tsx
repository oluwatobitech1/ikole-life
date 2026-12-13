"use client";
// On-screen controls for phones and tablets. Each button holds a key down in the shared input while it is pressed,
// so the game loop treats a thumb exactly like a keyboard.
import { type ReactNode, type RefObject } from "react";
import type { Input } from "./input";

function Hold({ code, input, label, className, children, once }: { code: string; input: RefObject<Input>; label: string; className: string; children: ReactNode; once?: boolean }) {
  const up = () => { if (!once) input.current.keys.delete(code); };
  return (
    <button
      type="button" aria-label={label}
      className={`pointer-events-auto grid touch-none select-none place-items-center rounded-full border-2 border-white/40 font-display font-bold text-white shadow-lg backdrop-blur-md active:scale-95 ${className}`}
      onPointerDown={(e) => {
        e.preventDefault();
        input.current.keys.add(code);
        // Keep the press even if the thumb slides off the button. Some browsers refuse capture: the button still works.
        try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* not captured */ }
      }}
      onPointerUp={up} onPointerCancel={up} onLostPointerCapture={up}
      onContextMenu={(e) => e.preventDefault()}
    >
      {children}
    </button>
  );
}

/** Pedals and horn while driving; jump while on foot. The steering and walking pad is the joystick. */
export function TouchControls({ input, driving, side, onEmotes }: { input: RefObject<Input>; driving: boolean; side: "left" | "right"; onEmotes: () => void }) {
  const place = side === "left" ? "right-4" : "left-4";
  return (
    <div className={`pointer-events-none absolute bottom-[calc(1.5rem+env(safe-area-inset-bottom))] ${place} flex items-end gap-3`}>
      {driving ? (
        <>
          <div className="flex flex-col gap-3">
            <Hold code="KeyH" input={input} label="Horn" className="size-14 bg-[#0e1530]/70 text-sm">HORN</Hold>
            <Hold code="Space" input={input} label="Handbrake" className="size-14 bg-[#0e1530]/70 text-xs">HAND<br />BRAKE</Hold>
          </div>
          <Hold code="KeyS" input={input} label="Brake and reverse" className="h-24 w-16 rounded-2xl bg-[#a1261b]/80 text-xs">BRAKE<br />REV</Hold>
          <Hold code="KeyW" input={input} label="Accelerate" className="h-32 w-20 rounded-2xl bg-[#2f6b4f]/85 text-sm">GAS</Hold>
        </>
      ) : (
        <>
          <div className="flex flex-col gap-3">
            <button type="button" aria-label="Emotes" onClick={onEmotes} className="pointer-events-auto grid size-14 place-items-center rounded-full border-2 border-white/40 bg-[#0e1530]/70 font-display text-xs font-bold text-white backdrop-blur-md">EMOTE</button>
            <Hold code="KeyZ" input={input} label="Crouch" className="size-14 bg-[#0e1530]/70 text-xs" once>CROUCH</Hold>
          </div>
          <Hold code="ShiftLeft" input={input} label="Run, hold to sprint" className="size-16 bg-[#0e1530]/70 text-sm">RUN</Hold>
          <Hold code="Space" input={input} label="Jump or climb" className="size-20 bg-[#26347a]/80" once>JUMP</Hold>
        </>
      )}
    </div>
  );
}
