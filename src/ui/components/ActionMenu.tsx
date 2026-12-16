import { DotsThree } from '@phosphor-icons/react';
import type React from 'react';
import { useEffect, useId, useRef, useState } from 'react';
import { Tooltip } from './Tooltip.tsx';

/**
 * Accessible keyboard-navigable popover menu (C-10).
 * Supports ArrowUp/ArrowDown/Home/End/Escape, optional trailing detail labels,
 * custom row triggers, accessory controls, and returns focus to trigger on Escape.
 */
export interface ActionMenuItem {
  readonly id: string;
  readonly label: string;
  readonly detail?: string;
  readonly icon?: React.ReactNode;
  readonly danger?: boolean;
  readonly disabled?: boolean;
  readonly dividerBefore?: boolean;
  readonly onSelect: () => void;
}

export interface ActionMenuTriggerProps {
  readonly ref: React.RefObject<HTMLButtonElement | null>;
  readonly type: 'button';
  readonly 'aria-haspopup': 'menu';
  readonly 'aria-expanded': boolean;
  readonly 'aria-controls': string | undefined;
  readonly onClick: (e: React.MouseEvent<HTMLButtonElement>) => void;
}

export function ActionMenu({
  ariaLabel,
  items,
  triggerClassName = '',
  iconSize = 20,
  containerClassName,
  menuWidth = 'auto',
  renderTrigger,
  trailingAccessory,
  belowTrigger,
}: {
  readonly ariaLabel: string;
  readonly items: readonly ActionMenuItem[];
  readonly triggerClassName?: string;
  readonly iconSize?: number;
  readonly containerClassName?: string;
  readonly menuWidth?: 'auto' | 'full';
  readonly renderTrigger?: (triggerProps: ActionMenuTriggerProps) => React.ReactNode;
  readonly trailingAccessory?: (closeMenu: () => void) => React.ReactNode;
  readonly belowTrigger?: (closeMenu: () => void) => React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const menuId = useId();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const itemsRef = useRef(items);
  itemsRef.current = items;

  useEffect(() => {
    if (!open) return;

    const firstEnabled = itemsRef.current.findIndex((item) => !item.disabled);
    const focusTimer =
      firstEnabled >= 0
        ? requestAnimationFrame(() => itemRefs.current[firstEnabled]?.focus())
        : null;

    const onPointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpen(false);
        triggerRef.current?.focus();
      }
    };

    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      if (focusTimer !== null) cancelAnimationFrame(focusTimer);
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const handleMenuKeyDown = (e: React.KeyboardEvent) => {
    const enabledIndices = items
      .map((item, idx) => (!item.disabled ? idx : -1))
      .filter((idx) => idx !== -1);
    if (enabledIndices.length === 0) return;

    const currentEl = document.activeElement;
    const currentIdx = itemRefs.current.findIndex((el) => el === currentEl);
    const posInEnabled = enabledIndices.indexOf(currentIdx);

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      const nextIdx =
        enabledIndices[(posInEnabled + 1) % enabledIndices.length] ?? enabledIndices[0]!;
      itemRefs.current[nextIdx]?.focus();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      const prevIdx =
        enabledIndices[(posInEnabled - 1 + enabledIndices.length) % enabledIndices.length] ??
        enabledIndices[0]!;
      itemRefs.current[prevIdx]?.focus();
    } else if (e.key === 'Home') {
      e.preventDefault();
      itemRefs.current[enabledIndices[0]!]?.focus();
    } else if (e.key === 'End') {
      e.preventDefault();
      itemRefs.current[enabledIndices[enabledIndices.length - 1]!]?.focus();
    }
  };

  const closeMenu = () => setOpen(false);

  const triggerProps: ActionMenuTriggerProps = {
    ref: triggerRef,
    type: 'button',
    'aria-haspopup': 'menu',
    'aria-expanded': open,
    'aria-controls': open ? menuId : undefined,
    onClick: (e) => {
      e.stopPropagation();
      setOpen((prev) => !prev);
    },
  };

  const menuPositionClass =
    menuWidth === 'full'
      ? 'left-0 right-0'
      : 'right-0 min-w-[calc(var(--space-16)*3+var(--space-1))]';

  const triggerContent = renderTrigger ? (
    renderTrigger(triggerProps)
  ) : (
    <Tooltip label={ariaLabel}>
      <button
        {...triggerProps}
        aria-label={ariaLabel}
        className={`touch-target motion-press inline-flex items-center justify-center w-[var(--size-control)] h-[var(--size-control)] rounded-[var(--radius-md)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-bg-hover)] cursor-pointer ${triggerClassName}`}
      >
        <DotsThree size={iconSize} weight="regular" aria-hidden="true" />
      </button>
    </Tooltip>
  );

  return (
    <div
      ref={containerRef}
      className={containerClassName ?? 'relative inline-flex shrink-0'}
    >
      {trailingAccessory ? (
        <div className="flex items-center justify-between gap-[var(--space-2)] min-h-[var(--size-row)]">
          {triggerContent}
          {trailingAccessory(closeMenu)}
        </div>
      ) : (
        triggerContent
      )}

      {belowTrigger?.(closeMenu)}

      {open && (
        <div
          id={menuId}
          role="menu"
          aria-label={ariaLabel}
          onKeyDown={handleMenuKeyDown}
          onClick={(e) => e.stopPropagation()}
          className={`motion-popover absolute ${menuPositionClass} top-[calc(100%+var(--space-1))] z-40 p-[var(--space-1)] rounded-[var(--radius-lg)] bg-[var(--color-bg-elevated)] border border-[var(--color-border-hairline)] shadow-[var(--shadow-popover)]`}
        >
          {items.map((item, idx) => (
            <div key={item.id}>
              {item.dividerBefore && (
                <hr className="my-[var(--space-1)] border-0 border-t border-[var(--color-border-soft)]" />
              )}
              <button
                ref={(el) => {
                  itemRefs.current[idx] = el;
                }}
                type="button"
                role="menuitem"
                disabled={item.disabled}
                onClick={() => {
                  if (item.disabled) return;
                  setOpen(false);
                  item.onSelect();
                }}
                className={`touch-target w-full flex items-center ${
                  item.detail !== undefined ? 'justify-between' : ''
                } gap-[var(--space-2)] min-h-[var(--size-control)] px-[var(--space-3)] py-[var(--space-2)] rounded-[var(--radius-md)] text-left whitespace-nowrap cursor-pointer transition-colors duration-[var(--duration-fast)] ease-[var(--ease-out)] ${
                  item.disabled
                    ? 'text-[var(--color-text-disabled)] cursor-not-allowed'
                    : item.danger
                      ? 'text-[var(--color-danger-text)] hover:bg-[var(--color-danger-subtle)] focus:bg-[var(--color-danger-subtle)]'
                      : 'text-[var(--color-text-primary)] hover:bg-[var(--color-bg-hover)] focus:bg-[var(--color-bg-hover)]'
                }`}
                style={{ font: 'var(--text-body)' }}
              >
                <span className="flex items-center gap-[var(--space-2)]">
                  {item.icon && (
                    <span className="shrink-0" aria-hidden="true">
                      {item.icon}
                    </span>
                  )}
                  <span>{item.label}</span>
                </span>
                {item.detail !== undefined && (
                  <span
                    className="tabular-nums text-[var(--color-text-secondary)]"
                    style={{ font: 'var(--text-caption)' }}
                  >
                    {item.detail}
                  </span>
                )}
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
