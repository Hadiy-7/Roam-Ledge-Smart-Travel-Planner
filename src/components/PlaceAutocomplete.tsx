import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { MapPin, Search, X } from 'lucide-react';
import { searchPlaces, type PlaceSuggestion } from '../data/places';

interface PlaceAutocompleteProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  onSelectPlace?: (place: PlaceSuggestion) => void;
  placeholder?: string;
  excludeName?: string;
}

function renderHighlighted(text: string, query: string) {
  const q = query.trim();
  if (!q) return text;
  const idx = text.toLowerCase().indexOf(q.toLowerCase());
  if (idx === -1) return text;
  return (
    <>
      {text.slice(0, idx)}
      <strong className="font-bold text-light-primary dark:text-dark-primary">
        {text.slice(idx, idx + q.length)}
      </strong>
      {text.slice(idx + q.length)}
    </>
  );
}

export function PlaceAutocomplete({
  label,
  value,
  onChange,
  onSelectPlace,
  placeholder = 'Search city or place',
  excludeName,
}: PlaceAutocompleteProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const listId = useId();

  const suggestions = useMemo(() => {
    const exclude = excludeName?.trim().toLowerCase();
    return searchPlaces(value, 8).filter(
      (p) => !exclude || p.name.toLowerCase() !== exclude
    );
  }, [value, excludeName]);

  const hasExactMatch = useMemo(
    () => suggestions.some((s) => s.name.toLowerCase() === value.trim().toLowerCase()),
    [suggestions, value]
  );

  useEffect(() => {
    setActiveIndex(0);
  }, [value, isOpen]);

  useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  const selectSuggestion = (place: PlaceSuggestion) => {
    onChange(place.name);
    onSelectPlace?.(place);
    setIsOpen(false);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (!isOpen && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      setIsOpen(true);
      return;
    }

    if (!isOpen) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (suggestions.length > 0) {
        setActiveIndex((prev) => (prev + 1) % suggestions.length);
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (suggestions.length > 0) {
        setActiveIndex((prev) => (prev - 1 + suggestions.length) % suggestions.length);
      }
    } else if (e.key === 'Enter' && suggestions.length > 0 && activeIndex < suggestions.length) {
      e.preventDefault();
      selectSuggestion(suggestions[activeIndex]);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      setIsOpen(false);
    }
  };

  return (
    <div ref={containerRef} className="relative flex flex-col gap-1">
      <label className="flex flex-col gap-1">
        <span className="font-label text-[12px] font-semibold text-light-on-surface dark:text-dark-on-surface">
          {label}
        </span>
        <div className="relative">
          <Search
            className="w-3.5 h-3.5 text-light-on-surface-variant dark:text-dark-on-surface-variant absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            ref={inputRef}
            type="text"
            role="combobox"
            aria-autocomplete="list"
            aria-expanded={isOpen}
            aria-controls={listId}
            aria-activedescendant={
              isOpen && suggestions.length > 0 && activeIndex < suggestions.length
                ? `${listId}-opt-${activeIndex}`
                : undefined
            }
            autoComplete="off"
            value={value}
            placeholder={placeholder}
            onFocus={() => setIsOpen(true)}
            onChange={(e) => {
              onChange(e.target.value);
              setIsOpen(true);
            }}
            onKeyDown={handleKeyDown}
            className="w-full min-h-[44px] rounded pl-8 pr-9 py-2 bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface font-body text-[14px] focus:outline-none focus:border-light-primary dark:focus:border-dark-primary focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary"
          />
          {value ? (
            <button
              type="button"
              aria-label={`Clear ${label}`}
              onMouseDown={(e) => {
                e.preventDefault();
                onChange('');
                setIsOpen(true);
                inputRef.current?.focus();
              }}
              className="w-5 h-5 inline-flex items-center justify-center rounded-full text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high absolute right-1.5 top-1/2 -translate-y-1/2"
            >
              <X className="w-3 h-3" aria-hidden="true" />
            </button>
          ) : null}
        </div>
      </label>

      {isOpen ? (
        <ul
          id={listId}
          role="listbox"
          aria-label={`${label} suggestions`}
          className="absolute left-0 right-0 top-full mt-1 z-40 max-h-60 overflow-y-auto rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant shadow-lg py-1"
        >
          {suggestions.length > 0 ? (
            suggestions.map((place, index) => {
              const isHighlighted = index === activeIndex;
              return (
                <li
                  key={`${place.name}-${place.state}`}
                  id={`${listId}-opt-${index}`}
                  role="option"
                  aria-selected={isHighlighted}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    selectSuggestion(place);
                  }}
                  onMouseEnter={() => setActiveIndex(index)}
                  className={`cursor-pointer w-full px-3 py-2.5 flex items-start justify-between gap-2 text-left transition-colors ${
                    isHighlighted
                      ? 'bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container'
                      : 'text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container dark:hover:bg-dark-surface-container'
                  }`}
                >
                  <div className="flex items-start gap-2 min-w-0">
                    <MapPin className="w-3.5 h-3.5 mt-0.5 text-light-primary dark:text-dark-primary shrink-0" aria-hidden="true" />
                    <div className="min-w-0">
                      <span className="block font-title text-[13px] leading-[17px] font-medium truncate">
                        {renderHighlighted(place.name, value)}
                      </span>
                      <span className="block font-body text-[11px] leading-[15px] text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                        {place.state}
                        {place.highlights ? ` · ${place.highlights.split(',')[0]}` : ''}
                      </span>
                    </div>
                  </div>
                  <span className="shrink-0 font-label text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
                    {place.kind}
                  </span>
                </li>
              );
            })
          ) : (
            <li role="presentation" className="px-3 py-2.5 text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
              No matching city in list.
            </li>
          )}

          {value.trim() && !hasExactMatch ? (
            <li
              role="option"
              aria-selected={false}
              onMouseDown={(e) => {
                e.preventDefault();
                onChange(value.trim());
                setIsOpen(false);
              }}
              className="cursor-pointer border-t border-light-outline-variant dark:border-dark-outline-variant mt-1 px-3 py-2.5 text-left text-[12px] font-label font-semibold text-light-primary dark:text-dark-primary hover:bg-light-surface-container dark:hover:bg-dark-surface-container truncate"
            >
              Use &ldquo;{value.trim()}&rdquo;
            </li>
          ) : null}
        </ul>
      ) : null}
    </div>
  );
}
