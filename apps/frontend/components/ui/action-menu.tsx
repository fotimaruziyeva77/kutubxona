"use client";

import * as React from "react";
import { Button } from "./button";
import { Icon, ICON_SIZE, type LucideIcon } from "./icon";

export type ActionMenuItem = {
  label: string;
  icon: LucideIcon;
  onSelect: () => void;
  disabled?: boolean;
};

/**
 * ActionMenu — kam ishlatiladigan amallar bitta tugma ortida.
 * Sarlavhada ikkitadan ortiq tugma turganda telefonda to'rt qatorga
 * bo'linib ketardi; asosiy amal ko'rinib turadi, qolgani shu yerda.
 * Esc va tashqariga bosish yopadi; Esc da fokus tugmaga qaytadi.
 */
export function ActionMenu({
  label,
  items,
  isLoading,
}: {
  label: string;
  items: ActionMenuItem[];
  isLoading?: boolean;
}) {
  const [open, setOpen] = React.useState(false);
  const rootRef = React.useRef<HTMLDivElement>(null);
  const menuId = React.useId();

  React.useEffect(() => {
    if (!open) return;
    const onPointer = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      rootRef.current?.querySelector("button")?.focus();
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="relative">
      <Button
        type="button"
        variant="outline"
        isLoading={isLoading}
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => setOpen((v) => !v)}
      >
        {label}
        <Icon.next
          aria-hidden="true"
          size={ICON_SIZE.sm}
          className={`transition-transform ${open ? "-rotate-90" : "rotate-90"}`}
        />
      </Button>
      {open && (
        <ul
          id={menuId}
          className="absolute left-0 z-30 mt-1 w-64 rounded-lg border border-line bg-white p-1 shadow-lg sm:left-auto sm:right-0"
        >
          {items.map(({ label: text, icon: ItemIcon, onSelect, disabled }) => (
            <li key={text}>
              <button
                type="button"
                disabled={disabled}
                onClick={() => {
                  setOpen(false);
                  onSelect();
                }}
                className="flex min-h-11 w-full items-center gap-2.5 rounded-md px-3 text-left text-sm text-slate-700 transition-colors hover:bg-surface-muted disabled:opacity-50"
              >
                <ItemIcon aria-hidden="true" size={ICON_SIZE.sm} className="shrink-0 text-slate-500" />
                {text}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
