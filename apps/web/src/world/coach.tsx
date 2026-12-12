"use client";
import { useEffect, useState, type RefObject } from "react";
import { Button } from "@/components/ui";
import type { Input } from "./input";

const KEYBOARD = [
  "Walk: hold W A S D or the arrow keys.",
  "Look around: drag with the mouse, or press Q and E.",
  "Run: hold Shift while you walk.",
  "That's it. Stand next to a car or bike and press F to drive it. R puts the camera behind you, and Esc opens the menu.",
];
const TOUCH = [
  "Walk: drag the round pad.",
  "Look around: drag anywhere else on the screen.",
  "Run: push the pad all the way to its edge.",
  "That's it. Walk up to a car or bike and tap Get in to drive it. Tap Menu any time for settings.",
];

/** A short first-visit guide that moves on as the person tries each action, and can be skipped. */
export function Coach({ input, touch, onFinish }: { input: RefObject<Input>; touch: boolean; onFinish: () => void }) {
  const [step, setStep] = useState(0);
  useEffect(() => {
    const id = setInterval(() => {
      const d = input.current.done;
      setStep(!d.walk ? 0 : !d.look ? 1 : !d.run ? 2 : 3);
    }, 200);
    return () => clearInterval(id);
  }, [input]);

  return (
    <div className={`pointer-events-none absolute inset-x-3 flex justify-center ${touch ? "bottom-44" : "bottom-6"}`}>
      <div className="pointer-events-auto flex max-w-md items-center gap-3 rounded-panel bg-surface px-4 py-3 text-ink shadow-lg">
        <p role="status" className="grow">{(touch ? TOUCH : KEYBOARD)[step]}</p>
        <Button variant="secondary" onClick={onFinish}>{step === 3 ? "Done" : "Skip"}</Button>
      </div>
    </div>
  );
}
