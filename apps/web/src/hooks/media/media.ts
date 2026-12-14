// Photo server state: uploading a cropped photo, and polling an upload until its sizes are made.
import type { Schemas } from '@tanoor/api-client';
import { type Query, type UseQueryResult, useIsMutating, useMutation, useQuery } from '@tanstack/react-query';
import { type ApiError, api, unwrap } from '@/api';

export type MediaAsset = Schemas['MediaAsset'];

const settled = (a: MediaAsset | undefined): boolean => a?.state === 'ready' || a?.state === 'failed';

/** The photo's processing state, polled every 1.5 s until it is ready or failed. Off for `null`. */
export const useMediaAsset = (id: string | null): UseQueryResult<MediaAsset, ApiError> =>
  useQuery({
    queryKey: ['media', id],
    enabled: id !== null,
    queryFn: async (): Promise<MediaAsset> =>
      unwrap(await api.GET('/media/{id}', { params: { path: { id: id ?? '' } } })),
    // Someone else's photo answers 404 here (asking is for your own uploads): stop, don't keep asking.
    refetchInterval: (q: Query<MediaAsset, ApiError>): number | false =>
      settled(q.state.data) || q.state.error?.status === 404 ? false : 1500,
  });

const UPLOAD = ['upload-photo'] as const;

/** Whether a photo is on its way up, so a form can wait for its id before saving. */
export const useUploadingPhoto = (): boolean => useIsMutating({ mutationKey: UPLOAD }) > 0;

// biome-ignore lint/nursery/useExplicitType: TanStack infers the mutation's types from the function.
export function useUploadPhoto() {
  return useMutation<MediaAsset, ApiError, Blob>({
    mutationKey: UPLOAD,
    mutationFn: async (photo: Blob): Promise<MediaAsset> => {
      const form = new FormData();
      form.append('file', photo, photo.type === 'image/jpeg' ? 'photo.jpg' : 'photo.webp');
      return unwrap(
        await api.POST('/media', {
          // The generated type describes the form's field; the body sent is the FormData itself.
          body: form as never,
          bodySerializer: (body: unknown): FormData => body as FormData,
        }),
      );
    },
  });
}
