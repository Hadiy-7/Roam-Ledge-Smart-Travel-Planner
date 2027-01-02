import { useCallback, useEffect, useRef, useState } from 'react';

export interface UseLocalStorageOptions {
  onError?: (error: unknown) => void;
}

export function useLocalStorage<T>(
  key: string,
  initialValue: T,
  options?: UseLocalStorageOptions
): [T, (value: T | ((prev: T) => T)) => void] {
  const onErrorRef = useRef(options?.onError);
  const initialRef = useRef(initialValue);

  useEffect(() => {
    onErrorRef.current = options?.onError;
  }, [options?.onError]);

  const [storedValue, setStoredValue] = useState<T>(() => {
    try {
      const item = window.localStorage.getItem(key);
      if (item !== null) {
        return JSON.parse(item) as T;
      }
    } catch {
      // Fall back safely when storage is unavailable or corrupt.
    }
    return initialValue;
  });

  const setValue = useCallback(
    (value: T | ((prev: T) => T)) => {
      let storageError: unknown = null;
      let hasStorageError = false;

      setStoredValue((prev) => {
        const next = value instanceof Function ? value(prev) : value;
        try {
          window.localStorage.setItem(key, JSON.stringify(next));
        } catch (err) {
          storageError = err;
          hasStorageError = true;
        }
        return next;
      });

      if (hasStorageError && onErrorRef.current) {
        onErrorRef.current(storageError);
      }
    },
    [key]
  );

  useEffect(() => {
    const handleStorage = (event: StorageEvent) => {
      if (event.key !== key) return;
      if (event.newValue === null) {
        setStoredValue(initialRef.current);
        return;
      }
      try {
        setStoredValue(JSON.parse(event.newValue) as T);
      } catch {
        // Ignore malformed cross-tab values.
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, [key]);

  return [storedValue, setValue];
}
