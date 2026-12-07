import { useEffect, useState } from 'react';

const HOVER_CAPABLE_QUERY = '(hover: hover) and (pointer: fine)';

/** Whether the active pointer supports true hover (`hover: hover` and `pointer: fine`). */
export const useHoverCapable = (): boolean => {
  const [isHoverCapable, setIsHoverCapable] = useState(false);

  useEffect(() => {
    const mediaQuery = window.matchMedia(HOVER_CAPABLE_QUERY);
    setIsHoverCapable(mediaQuery.matches);

    const handleChange = (event: MediaQueryListEvent): void => {
      setIsHoverCapable(event.matches);
    };

    mediaQuery.addEventListener('change', handleChange);
    return () => mediaQuery.removeEventListener('change', handleChange);
  }, []);

  return isHoverCapable;
};
