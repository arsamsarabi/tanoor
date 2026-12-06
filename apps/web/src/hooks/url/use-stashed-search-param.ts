import { useNavigate } from '@tanstack/react-router';
import { useEffect, useState } from 'react';

/**
 * Keeps a one-time secret from the URL (`?token=`, `?invite=`) in state and removes it from the address
 * bar and history, so it isn't left behind in a screenshot or a shared link.
 */
export function useStashedSearchParam(name: string, value: string | undefined): string | undefined {
  const navigate = useNavigate();
  const [stashed, setStashed] = useState(value);
  useEffect(() => {
    if (!value) return;
    setStashed(value);
    void navigate({
      to: '.',
      // `as never`: the target route is unknown here, so its search type can't be named.
      search: ((prev: Record<string, unknown>) => ({ ...prev, [name]: undefined })) as never,
      replace: true,
    });
  }, [name, value, navigate]);
  return value ?? stashed;
}
