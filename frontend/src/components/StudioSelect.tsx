import type { KeyboardEvent as ReactKeyboardEvent } from "react";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { CheckIcon, ChevronDownIcon } from "./Icons";

export interface StudioSelectOption {
  value: string;
  label: string;
  sublabel?: string;
}

interface StudioSelectProps {
  id: string;
  label: string;
  value: string;
  options: StudioSelectOption[];
  onChange: (value: string) => void;
  compact?: boolean;
  tabular?: boolean;
}

export function StudioSelect({
  id,
  label,
  value,
  options,
  onChange,
  compact = false,
  tabular = false,
}: StudioSelectProps) {
  const popoverId = useId();
  const labelId = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const [isOpen, setIsOpen] = useState(false);

  const selectedOption = options.find((opt) => opt.value === value) ?? options[0];

  const syncPopoverGeometry = useCallback(() => {
    const trigger = triggerRef.current;
    const pop = popoverRef.current;
    if (!trigger || !pop) return;

    const rect = trigger.getBoundingClientRect();
    const minMenuWidth = Math.round(Math.max(rect.width, compact ? 224 : 272));
    const maxAllowedWidth = Math.max(200, window.innerWidth - 24);
    const effectiveWidth = Math.min(minMenuWidth, maxAllowedWidth);

    const overflowsRight = rect.left + effectiveWidth > window.innerWidth - 12;
    const left = overflowsRight
      ? Math.max(12, rect.right - effectiveWidth)
      : Math.max(12, Math.min(rect.left, window.innerWidth - effectiveWidth - 12));

    const spaceBelow = window.innerHeight - rect.bottom - 12;
    const spaceAbove = rect.top - 12;
    const estimatedHeight = Math.min(336, Math.max(120, options.length * 52 + 16));
    const openUpward = spaceBelow < 180 && spaceAbove > spaceBelow;

    const maxBlockSize = Math.max(
      140,
      Math.min(336, openUpward ? spaceAbove - 6 : spaceBelow - 6),
    );
    const top = openUpward
      ? Math.max(12, rect.top - Math.min(estimatedHeight, maxBlockSize) - 6)
      : Math.min(rect.bottom + 6, Math.max(12, window.innerHeight - maxBlockSize - 12));

    const originVertical = openUpward ? "bottom" : "top";
    const originHorizontal = overflowsRight ? "right" : "left";

    pop.style.left = `${Math.round(left)}px`;
    pop.style.top = `${Math.round(top)}px`;
    pop.style.minWidth = `${effectiveWidth}px`;
    pop.style.maxBlockSize = `${Math.round(maxBlockSize)}px`;
    pop.style.transformOrigin = `${originVertical} ${originHorizontal}`;
  }, [compact, options.length]);

  useEffect(() => {
    const pop = popoverRef.current;
    if (!pop) return;

    function handleBeforeToggle(event: Event) {
      const toggleEvent = event as ToggleEvent;
      if (toggleEvent.newState === "open") {
        syncPopoverGeometry();
      }
    }

    function handleToggle(event: Event) {
      const toggleEvent = event as ToggleEvent;
      const openNow = toggleEvent.newState === "open";
      setIsOpen(openNow);
      if (openNow) {
        syncPopoverGeometry();
        requestAnimationFrame(() => {
          const activeBtn = pop?.querySelector<HTMLButtonElement>("[aria-selected='true']");
          activeBtn?.focus();
        });
      }
    }

    pop.addEventListener("beforetoggle", handleBeforeToggle);
    pop.addEventListener("toggle", handleToggle);
    return () => {
      pop.removeEventListener("beforetoggle", handleBeforeToggle);
      pop.removeEventListener("toggle", handleToggle);
    };
  }, [syncPopoverGeometry]);

  useEffect(() => {
    if (!isOpen) return;
    const onResizeOrScroll = () => syncPopoverGeometry();
    window.addEventListener("resize", onResizeOrScroll);
    window.addEventListener("scroll", onResizeOrScroll, true);
    return () => {
      window.removeEventListener("resize", onResizeOrScroll);
      window.removeEventListener("scroll", onResizeOrScroll, true);
    };
  }, [isOpen, syncPopoverGeometry]);

  function closePopover(restoreFocus: boolean) {
    const pop = popoverRef.current;
    if (pop && pop.matches(":popover-open")) {
      pop.hidePopover();
    }
    if (restoreFocus) {
      triggerRef.current?.focus();
    }
  }

  function handleTriggerClick() {
    const pop = popoverRef.current;
    if (!pop) return;
    syncPopoverGeometry();
    if (pop.matches(":popover-open")) {
      pop.hidePopover();
    } else {
      pop.showPopover();
    }
  }

  function handleOptionSelect(nextValue: string) {
    onChange(nextValue);
    closePopover(true);
  }

  function handleListboxKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
    const pop = popoverRef.current;
    if (!pop) return;
    const buttons = Array.from(pop.querySelectorAll<HTMLButtonElement>("[role='option']"));
    if (buttons.length === 0) return;

    const currentIdx = buttons.findIndex((btn) => btn === document.activeElement);

    if (event.key === "ArrowDown") {
      event.preventDefault();
      const next = buttons[(currentIdx + 1) % buttons.length];
      next.focus();
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      const prev = buttons[(currentIdx - 1 + buttons.length) % buttons.length];
      prev.focus();
    } else if (event.key === "Home") {
      event.preventDefault();
      buttons[0].focus();
    } else if (event.key === "End") {
      event.preventDefault();
      buttons[buttons.length - 1].focus();
    } else if (event.key === "Escape") {
      event.preventDefault();
      closePopover(true);
    }
  }

  return (
    <div className="control-field">
      <span id={labelId} className="control-label">
        {label}
      </span>
      <div className="studio-select-wrap">
        <button
          ref={triggerRef}
          id={id}
          type="button"
          className={`studio-select-trigger${compact ? " studio-select-trigger--compact" : ""}${tabular ? " tabular" : ""}`}
          aria-haspopup="listbox"
          aria-expanded={isOpen}
          aria-controls={popoverId}
          aria-labelledby={`${labelId} ${id}`}
          onClick={handleTriggerClick}
        >
          <span className="studio-select-trigger-text">
            {selectedOption ? selectedOption.label : "Select…"}
          </span>
          <span className="studio-select-chevron">
            <ChevronDownIcon />
          </span>
        </button>

        <div
          ref={popoverRef}
          id={popoverId}
          popover="auto"
          role="listbox"
          aria-labelledby={labelId}
          className="studio-select-popover"
          onKeyDown={handleListboxKeyDown}
        >
          {options.map((opt) => {
            const isSelected = opt.value === value;
            return (
              <button
                key={opt.value}
                type="button"
                role="option"
                aria-selected={isSelected}
                className={`studio-select-option${isSelected ? " studio-select-option--active" : ""}${tabular ? " tabular" : ""}`}
                onClick={() => handleOptionSelect(opt.value)}
              >
                <span className="studio-select-option-main">
                  <span className="studio-select-option-label">{opt.label}</span>
                  {opt.sublabel ? (
                    <span className="studio-select-option-sub">{opt.sublabel}</span>
                  ) : null}
                </span>
                {isSelected ? (
                  <span className="studio-select-check">
                    <CheckIcon />
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
