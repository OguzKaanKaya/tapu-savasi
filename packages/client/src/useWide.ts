import { useEffect, useState } from 'react';

/** Geniş ekran mı (üç sütunlu masaüstü düzeni)? */
export function useWide(query = '(min-width: 1100px)'): boolean {
  const get = () => typeof window !== 'undefined' && window.matchMedia(query).matches;
  const [wide, setWide] = useState(get);
  useEffect(() => {
    const m = window.matchMedia(query);
    const on = () => setWide(m.matches);
    m.addEventListener('change', on);
    return () => m.removeEventListener('change', on);
  }, [query]);
  return wide;
}
