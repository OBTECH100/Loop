"use client";

import { useRef } from "react";
import { cn } from "@/lib/utils";

const LENGTH = 6;

/**
 * Six boxes for a one-time code. Typing moves forward, Backspace moves back, and pasting a whole code (or letting the phone
 * fill it from the email, via autocomplete="one-time-code") fills every box. Digits only.
 */
export function OtpInput({
  value,
  onChange,
  disabled,
  invalid,
  autoFocus,
}: {
  value: string;
  onChange: (next: string) => void;
  disabled?: boolean;
  invalid?: boolean;
  autoFocus?: boolean;
}) {
  const refs = useRef<Array<HTMLInputElement | null>>([]);
  const focus = (i: number) => refs.current[Math.max(0, Math.min(LENGTH - 1, i))]?.focus();
  const digits = Array.from({ length: LENGTH }, (_, i) => value[i] ?? "");

  function setAt(i: number, entered: string) {
    const clean = entered.replace(/\D/g, "");
    if (!clean) return;
    // Typing (or a phone autofilling the whole code into one box) can deliver several digits at once.
    const next = (value.slice(0, i) + clean).slice(0, LENGTH);
    onChange(next);
    focus(Math.min(next.length, LENGTH - 1));
  }

  return (
    <div role="group" aria-label="6-digit verification code" className="flex justify-center gap-2 sm:gap-2.5">
      {digits.map((d, i) => (
        <input
          key={i}
          ref={(el) => {
            refs.current[i] = el;
          }}
          value={d}
          inputMode="numeric"
          pattern="[0-9]*"
          autoComplete={i === 0 ? "one-time-code" : "off"}
          autoFocus={autoFocus && i === 0}
          maxLength={LENGTH}
          disabled={disabled}
          aria-label={`Digit ${i + 1} of ${LENGTH}`}
          aria-invalid={invalid || undefined}
          onChange={(e) => setAt(i, e.target.value)}
          onFocus={(e) => e.target.select()}
          onKeyDown={(e) => {
            if (e.key === "Backspace") {
              e.preventDefault();
              if (d) onChange(value.slice(0, i) + value.slice(i + 1));
              else if (i > 0) {
                onChange(value.slice(0, i - 1) + value.slice(i));
                focus(i - 1);
              }
            } else if (e.key === "ArrowLeft") focus(i - 1);
            else if (e.key === "ArrowRight") focus(i + 1);
          }}
          onPaste={(e) => {
            e.preventDefault();
            const pasted = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, LENGTH);
            if (!pasted) return;
            onChange(pasted);
            focus(Math.min(pasted.length, LENGTH - 1));
          }}
          className={cn(
            "h-12 w-10 rounded-lg border bg-surface-card text-center text-xl font-semibold text-ink shadow-[0_1px_2px_rgba(16,24,40,0.04)] outline-none transition sm:h-14 sm:w-12 sm:text-2xl",
            "focus:border-brand-500 focus:ring-2 focus:ring-brand-500/25 disabled:opacity-60",
            invalid ? "border-negative-500" : "border-surface-line",
          )}
        />
      ))}
    </div>
  );
}
