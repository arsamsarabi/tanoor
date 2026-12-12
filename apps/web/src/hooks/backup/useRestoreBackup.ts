import { type UseMutationResult, useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { sessionQuery } from '@/hooks/session';
import { offline, type RestoreResult, restoreBackup } from '@/services';

/**
 * Uploads a backup file and replaces the instance with it. The restore ends every session, so on success
 * nothing of this account stays on the device and the admin goes to sign in.
 */
export function useRestoreBackup(): UseMutationResult<RestoreResult, Error, File> {
  const qc = useQueryClient();
  const navigate = useNavigate();
  return useMutation({
    mutationFn: (file: File): Promise<RestoreResult> => restoreBackup(file),
    onSuccess: async (): Promise<void> => {
      await offline.wipe();
      qc.clear();
      qc.setQueryData(sessionQuery.queryKey, null);
      await navigate({ to: '/sign-in', ignoreBlocker: true });
    },
  });
}
