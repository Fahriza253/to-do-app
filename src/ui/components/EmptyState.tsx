import type React from 'react';

/**
 * Empty state block (C-17, PRODUCT.md section 8.3).
 * Uses a 64px tint tile with a 32px Phosphor icon, title-md, and body description.
 */
export function EmptyState({
  icon,
  tileColor,
  iconColor,
  title,
  description,
}: {
  readonly icon: React.ReactNode;
  readonly tileColor: string;
  readonly iconColor: string;
  readonly title: string;
  readonly description: string;
}) {
  return (
    <div className="flex flex-col items-center justify-center text-center mx-auto py-[var(--space-16)] max-w-[var(--size-empty-max)]">
      <div
        className="flex items-center justify-center w-[var(--space-16)] h-[var(--space-16)] rounded-[var(--radius-lg)]"
        style={{ background: tileColor, color: iconColor }}
        aria-hidden="true"
      >
        {icon}
      </div>
      <h2
        className="mt-[var(--space-4)] text-[var(--color-text-primary)]"
        style={{ font: 'var(--text-title-md)', textWrap: 'balance' }}
      >
        {title}
      </h2>
      <p
        className="mt-[var(--space-2)] text-[var(--color-text-secondary)]"
        style={{ font: 'var(--text-body)' }}
      >
        {description}
      </p>
    </div>
  );
}
