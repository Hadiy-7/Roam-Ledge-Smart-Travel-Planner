import type { KeyboardEvent } from 'react';

export interface FilterTabItem<T extends string> {
  id: T;
  label: string;
}

interface FilterTabsProps<T extends string> {
  ariaLabel: string;
  items: FilterTabItem<T>[];
  activeId: T;
  onChange: (id: T) => void;
}

export function FilterTabs<T extends string>({ ariaLabel, items, activeId, onChange }: FilterTabsProps<T>) {
  const handleKeyDown = (e: KeyboardEvent<HTMLButtonElement>, index: number) => {
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      const next = items[(index + 1) % items.length];
      onChange(next.id);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      const prev = items[(index - 1 + items.length) % items.length];
      onChange(prev.id);
    }
  };

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1"
    >
      {items.map((item, idx) => {
        const isActive = item.id === activeId;
        return (
          <button
            key={item.id}
            role="tab"
            type="button"
            aria-selected={isActive}
            tabIndex={isActive ? 0 : -1}
            onClick={() => onChange(item.id)}
            onKeyDown={(e) => handleKeyDown(e, idx)}
            className={`shrink-0 px-3 py-1.5 rounded-full font-label text-[12px] font-semibold whitespace-nowrap transition-colors duration-120 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary min-h-[34px] ${
              isActive
                ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary'
                : 'bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface-variant dark:text-dark-on-surface-variant border border-light-outline-variant dark:border-dark-outline-variant hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high'
            }`}
          >
            {item.label}
          </button>
        );
      })}
    </div>
  );
}
