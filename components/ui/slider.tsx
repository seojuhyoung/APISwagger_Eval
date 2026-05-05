"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

export interface SliderProps {
  value?: number[];
  defaultValue?: number[];
  min?: number;
  max?: number;
  step?: number;
  onValueChange?: (value: number[]) => void;
  disabled?: boolean;
  className?: string;
}

const Slider = React.forwardRef<HTMLInputElement, SliderProps>(
  ({ className, value, defaultValue, min = 0, max = 100, step = 1, onValueChange, disabled, ...props }, ref) => {
    const [internalValue, setInternalValue] = React.useState<number>(
      (value?.[0] ?? defaultValue?.[0] ?? min)
    );
    const currentValue =
      (value !== undefined ? value[0] : internalValue) ?? min;
    const pct = ((currentValue - min) / (max - min)) * 100;

    function handleChange(e: React.ChangeEvent<HTMLInputElement>) {
      const next = Number(e.target.value);
      setInternalValue(next);
      onValueChange?.([next]);
    }

    return (
      <div className={cn("relative flex w-full touch-none select-none items-center", className)}>
        <div className="relative h-2 w-full grow overflow-hidden rounded-full bg-secondary">
          <div className="absolute h-full bg-primary" style={{ width: `${pct}%` }} />
        </div>
        <input
          ref={ref}
          type="range"
          min={min}
          max={max}
          step={step}
          value={currentValue}
          onChange={handleChange}
          disabled={disabled}
          className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
          aria-valuemin={min}
          aria-valuemax={max}
          aria-valuenow={currentValue}
          {...props}
        />
        <div
          className="absolute block h-5 w-5 rounded-full border-2 border-primary bg-background shadow transition-colors pointer-events-none"
          style={{ left: `calc(${pct}% - 10px)` }}
        />
      </div>
    );
  }
);
Slider.displayName = "Slider";

export { Slider };
