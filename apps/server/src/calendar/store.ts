// The DavStore for one signed-in person over the meal plan: "My meals" and one calendar per household.
// Who may see or change a calendar is core's mealPlanActions, as in the web app.
import { type CalendarMeal, readMealEvent, slotForTime, writeMealEvent } from '@tanoor/core/calendar';
import { ForbiddenError, NotFoundError, ValidationError } from '@tanoor/core/errors';
import { mealPlanActions } from '@tanoor/core/meal-plans';
import { type Db, type Executor, repo } from '@tanoor/db';
import { checkRoom, getSettings, planFor } from '@/meal-plan';
import { MEAL_PLAN_LIMITS } from '@/meal-plan/schemas';
import { personalLinks, sharedLinks } from './links';
import {
  checkPreconditions,
  type DavChange,
  type DavCollection,
  type DavEtag,
  type DavObject,
  type DavStore,
  MAX_SYNC_CHANGES,
  PreconditionFailed,
  type Preconditions,
  type TimeRange,
} from './protocol';

export const MY_MEALS = 'mine';
const MY_MEALS_NAME = 'My meals';
const MAX_NAME = 255;
const DAY_MS = 86_400_000;
/** Bounds what listing a calendar builds: past this a meal's extras are not kept, as with one too large. */
export const MAX_CALENDAR_EXTRA = 4_000_000;

const etag = (seq: number): string => `"${seq}"`;
/** A day either side of the instant: meals are floating, and one too many beats one missing. */
const dayAround = (at: Date | null, days: number): string | undefined =>
  at ? new Date(at.getTime() + days * DAY_MS).toISOString().slice(0, 10) : undefined;

export interface StoreDeps {
  db: Db;
  appUrl: string;
}

export function davStore({ db, appUrl }: StoreDeps, user: { id: string; name: string; email: string }): DavStore {
  const households = async (): Promise<Map<string, repo.HouseholdRow>> =>
    new Map((await repo.listHouseholdsOf(db, user.id)).map((h) => [h.id, h]));

  const planOf = (c: DavCollection): repo.MealPlanTarget =>
    c.id === MY_MEALS ? { ownerUserId: user.id } : { householdId: c.id };

  /** The plan to write to, checked again at the write. */
  const writable = async (c: DavCollection): Promise<repo.MealPlanTarget> =>
    planFor(user.id, await households(), c.id === MY_MEALS ? null : c.id);

  const find = async (ex: Executor, plan: repo.MealPlanTarget, name: string): Promise<repo.MealObjectRow | undefined> =>
    (await repo.listMealObjects(ex, plan, { names: [name] }))[0];

  /** The object at `name` with its meal and calendar locked, in the order a web edit takes them. */
  async function lockedObject(
    tx: Executor,
    plan: repo.MealPlanTarget,
    name: string,
  ): Promise<repo.MealObjectRow | undefined> {
    const seen = await find(tx, plan, name);
    if (seen) await repo.lockMealEntry(tx, seen.entry.id);
    await repo.lockMealCalendar(tx, plan);
    return find(tx, plan, name);
  }

  return {
    user,
    async collections(): Promise<DavCollection[]> {
      const mine: DavCollection = {
        id: MY_MEALS,
        name: MY_MEALS_NAME,
        color: null,
        readOnly: false,
        ctag: await repo.mealCalendarCtag(db, { ownerUserId: user.id }),
      };
      const shared = [...(await households()).values()].map(
        async (h): Promise<DavCollection> => ({
          id: h.id,
          name: h.name,
          color: null,
          readOnly: !mealPlanActions({ ownerUserId: null, householdId: h.id }, user.id, h.role).includes('edit'),
          ctag: await repo.mealCalendarCtag(db, { householdId: h.id }),
        }),
      );
      return [mine, ...(await Promise.all(shared))];
    },

    async list(c: DavCollection, range: TimeRange | null): Promise<DavEtag[]> {
      const rows = await repo.listMealObjects(db, planOf(c), {
        from: dayAround(range?.start ?? null, -1),
        to: dayAround(range?.end ?? null, 1),
      });
      return rows.map((r) => ({ name: r.name, etag: etag(r.seq) }));
    },

    async get(c: DavCollection, names: readonly string[]): Promise<DavObject[]> {
      const rows = await repo.listMealObjects(db, planOf(c), { names });
      const entries = rows.map((r) => r.entry);
      const links = c.id === MY_MEALS ? personalLinks : sharedLinks;
      const url = await links(db, user.id, appUrl, entries);
      return rows.map((r) => {
        const e = r.entry;
        const meal: CalendarMeal = {
          uid: r.uid ?? e.id,
          startDate: e.startDate,
          startTime: e.startTime,
          name: e.name,
          recipeYield: e.recipeYield,
          description: e.description,
          url: url(e),
          dateModified: e.dateModified,
          extra: r.extra,
        };
        return { name: r.name, etag: etag(r.seq), ics: writeMealEvent(meal) };
      });
    },

    changes: (c: DavCollection, since: number): Promise<DavChange[]> =>
      repo.listMealChanges(db, planOf(c), since, MAX_SYNC_CHANGES + 1),

    async put(c: DavCollection, name: string, ics: string, pre: Preconditions): Promise<{ created: boolean }> {
      if (name.length > MAX_NAME) throw new ValidationError('That file name is too long');
      const plan = await writable(c);
      const timeZone = (await repo.findCalendarTimeZone(db, user.id)) ?? 'UTC';
      const event = readMealEvent(ics, { timeZone, limits: MEAL_PLAN_LIMITS });
      const { slots } = await getSettings(db, user.id);

      return db.transaction(async (tx) => {
        const at = await lockedObject(tx, plan, name);
        checkPreconditions(at ? etag(at.seq) : null, pre);
        const save = async (id: string): Promise<void> => {
          const room = MAX_CALENDAR_EXTRA - (event.extra ? await repo.mealExtrasLength(tx, plan, id) : 0);
          await repo.saveMealCaldav(tx, id, event.uid, event.extra && event.extra.length <= room ? event.extra : null);
        };
        const fields = {
          startDate: event.startDate,
          name: event.name,
          recipeYield: event.recipeYield,
          description: event.description,
        };
        if (at) {
          if ((at.uid ?? at.entry.id) !== event.uid) {
            throw new ValidationError('The UID does not match the event at this address');
          }
          // An all-day event keeps the meal's time; a new time takes the meal of the day nearest to it.
          const before = at.entry.startTime.slice(0, 5);
          const startTime = event.startTime ?? before;
          if (event.startDate !== at.entry.startDate) await checkRoom(tx, plan, event.startDate);
          const updated = await repo.updateMealEntry(tx, at.entry.id, at.entry.version, {
            ...fields,
            startTime,
            ...(startTime !== before ? { mealSlot: slotForTime(startTime, slots) } : {}),
          });
          if (!updated) throw new PreconditionFailed();
          await save(at.entry.id);
          return { created: false };
        }
        if (await repo.mealUidTaken(tx, plan, event.uid)) {
          throw new ForbiddenError('An event with this UID is already in the calendar');
        }
        await checkRoom(tx, plan, event.startDate);
        const startTime = event.startTime ?? slots.find((s) => s.slot === 'dinner')?.time ?? '19:00';
        const id = crypto.randomUUID();
        await repo.nameMealObject(tx, plan, id, name);
        // A new event is a free-text meal: no recipe is guessed from its title.
        await repo.insertMealEntry(
          tx,
          {
            ...plan,
            ...fields,
            createdByUserId: user.id,
            startTime,
            mealSlot: slotForTime(startTime, slots),
            recipeId: null,
          },
          id,
        );
        await save(id);
        return { created: true };
      });
    },

    async remove(c: DavCollection, name: string, pre: Preconditions): Promise<void> {
      const plan = await writable(c);
      await db.transaction(async (tx) => {
        const at = await lockedObject(tx, plan, name);
        if (!at) throw new NotFoundError('meal not found');
        checkPreconditions(etag(at.seq), pre);
        if (!(await repo.deleteMealEntry(tx, at.entry.id, at.entry.version))) throw new PreconditionFailed();
      });
    },
  };
}
