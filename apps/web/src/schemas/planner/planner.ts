import { z } from 'zod';

/** `/planner?view=month&date=2027-01-04`. Anything bad is dropped: the week of today. */
export const plannerSearchSchema = z.object({
  view: z.literal('month').optional().catch(undefined),
  date: z.iso
    .date()
    .refine((d) => d >= '2000-01-01' && d <= '2199-12-31')
    .optional()
    .catch(undefined),
});
export type PlannerSearch = z.infer<typeof plannerSearchSchema>;
