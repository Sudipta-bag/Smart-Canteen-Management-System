"use client";

import React, {
  Children,
  isValidElement,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Check, ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

interface SelectChangeEvent {
  target: { value: string };
}

interface SelectProps {
  label?: string;
  id?: string;
  name?: string;
  value?: string;
  defaultValue?: string;
  disabled?: boolean;
  required?: boolean;
  className?: string;
  onChange?: (e: SelectChangeEvent) => void;
  children?: React.ReactNode;
}

function extractOptions(children: React.ReactNode): SelectOption[] {
  const result: SelectOption[] = [];
  Children.forEach(children, (child) => {
    if (!isValidElement<{ value?: string | number; disabled?: boolean; children?: React.ReactNode }>(child)) {
      return;
    }
    if (child.type === "option") {
      const text =
        typeof child.props.children === "string" ||
        typeof child.props.children === "number"
          ? String(child.props.children)
          : String(child.props.value ?? "");
      const val =
        child.props.value !== undefined ? String(child.props.value) : text;
      result.push({
        value: val,
        label: text,
        disabled: Boolean(child.props.disabled),
      });
    }
  });
  return result;
}

export function Select({
  label,
  className,
  children,
  id,
  name,
  value,
  defaultValue,
  disabled = false,
  onChange,
}: SelectProps) {
  const options = useMemo(() => extractOptions(children), [children]);
  const [internalValue, setInternalValue] = useState(
    defaultValue ?? options[0]?.value ?? ""
  );
  const currentValue = value !== undefined ? String(value) : internalValue;

  const [open, setOpen] = useState(false);
  const [menuStyle, setMenuStyle] = useState<React.CSSProperties>({});
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const selectedOption =
    options.find((opt) => opt.value === currentValue) ?? options[0];

  const updatePosition = React.useCallback(() => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom;
    const estimatedHeight = Math.min(240, options.length * 40 + 12);
    const openUpward = spaceBelow < estimatedHeight && rect.top > spaceBelow;

    setMenuStyle({
      position: "fixed",
      left: Math.max(8, rect.left),
      width: rect.width,
      zIndex: 90,
      ...(openUpward
        ? { bottom: window.innerHeight - rect.top + 6 }
        : { top: rect.bottom + 6 }),
    });
  }, [options.length]);

  useEffect(() => {
    if (!open) return;
    updatePosition();

    const handleOutside = (event: MouseEvent | TouchEvent) => {
      const target = event.target as Node;
      if (
        triggerRef.current?.contains(target) ||
        menuRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
    };

    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };

    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("touchstart", handleOutside, { passive: true });
    document.addEventListener("keydown", handleKey);
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);

    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("touchstart", handleOutside);
      document.removeEventListener("keydown", handleKey);
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
    };
  }, [open, updatePosition]);

  function selectOption(opt: SelectOption) {
    if (opt.disabled) return;
    if (value === undefined) {
      setInternalValue(opt.value);
    }
    onChange?.({ target: { value: opt.value } });
    setOpen(false);
  }

  return (
    <div className="w-full space-y-1.5">
      {label && (
        <label
          htmlFor={id}
          className="block text-xs font-semibold text-slate-700"
        >
          {label}
        </label>
      )}
      {name && <input type="hidden" name={name} value={currentValue} />}
      <button
        ref={triggerRef}
        id={id}
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => {
          if (disabled) return;
          if (!open) updatePosition();
          setOpen((v) => !v);
        }}
        className={cn(
          "flex h-11 w-full items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 text-left text-sm font-medium text-slate-900 outline-none transition cursor-pointer hover:border-slate-300 focus:border-[#F96D2F] focus:ring-3 focus:ring-[#F96D2F]/15 disabled:cursor-not-allowed disabled:opacity-60",
          open && "border-[#F96D2F] ring-3 ring-[#F96D2F]/15",
          className
        )}
      >
        <span className="truncate">{selectedOption?.label ?? "Select..."}</span>
        <ChevronDown
          className={cn(
            "h-4 w-4 shrink-0 text-slate-400 transition-transform duration-150",
            open && "rotate-180 text-[#F96D2F]"
          )}
        />
      </button>

      {open && (
        <div
          ref={menuRef}
          role="listbox"
          style={menuStyle}
          className="max-h-60 overflow-y-auto rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl ring-1 ring-slate-950/5"
        >
          {options.map((opt) => {
            const isSelected = opt.value === currentValue;
            return (
              <button
                key={opt.value}
                type="button"
                role="option"
                aria-selected={isSelected}
                disabled={opt.disabled}
                onClick={() => selectOption(opt)}
                className={cn(
                  "flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-sm transition cursor-pointer",
                  opt.disabled
                    ? "cursor-not-allowed text-slate-300"
                    : isSelected
                    ? "bg-[#FFF5EF] font-bold text-[#F96D2F]"
                    : "font-medium text-slate-700 hover:bg-slate-100 hover:text-[#141728]"
                )}
              >
                <span className="truncate">{opt.label}</span>
                {isSelected && (
                  <Check className="h-4 w-4 shrink-0 text-[#F96D2F]" />
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
