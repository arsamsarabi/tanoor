import { IconFlag, IconStar } from '@tabler/icons-react';
import { COMMENT_MAX } from '@tanoor/core/instance';
import { Link } from '@tanstack/react-router';
import { type ChangeEvent, type FormEvent, type ReactElement, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FormError } from '@/components';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { type Engagement, type Review, useDeleteReview, useSaveReview } from '@/hooks';
import { ReportComment } from './Comments';

const STARS = [1, 2, 3, 4, 5] as const;

const Stars = ({ value }: { readonly value: number }): ReactElement => (
  <span aria-hidden className="inline-flex">
    {STARS.map((n: number) => (
      <IconStar key={n} size={18} fill={n <= value ? 'currentColor' : 'none'} />
    ))}
  </span>
);

function ReviewForm({
  recipeId,
  mine,
}: {
  readonly recipeId: string;
  readonly mine: Review | undefined;
}): ReactElement {
  const { t } = useTranslation();
  const save = useSaveReview(recipeId);
  const remove = useDeleteReview(recipeId);
  const [rating, setRating] = useState(mine?.rating ?? 0);
  const [text, setText] = useState(mine?.text ?? '');
  const submit = (e: FormEvent): void => {
    e.preventDefault();
    if (rating) save.mutate({ rating, text: text.trim() || null });
  };
  return (
    <form onSubmit={submit} className="flex flex-col gap-2">
      <fieldset className="m-0 flex min-w-0 flex-col gap-1 border-0 p-0">
        <legend className="font-medium">{mine ? t('reviews.yours') : t('reviews.rate')}</legend>
        <div className="flex">
          {STARS.map((n: number) => (
            <Button
              key={n}
              type="button"
              variant="ghost"
              className="h-11 min-w-11 px-2"
              aria-pressed={rating === n}
              aria-label={t(n === 1 ? 'reviews.starOne' : 'reviews.starOther', { count: n })}
              onClick={() => setRating(n)}
            >
              <IconStar aria-hidden fill={n <= rating ? 'currentColor' : 'none'} />
            </Button>
          ))}
        </div>
      </fieldset>
      <Label htmlFor="review-text">{t('reviews.words')}</Label>
      <Textarea
        id="review-text"
        value={text}
        rows={3}
        maxLength={COMMENT_MAX}
        onChange={(e: ChangeEvent<HTMLTextAreaElement>): void => setText(e.currentTarget.value)}
      />
      {save.isError || remove.isError ? <FormError message={t('reviews.error')} /> : null}
      <div className="flex gap-2">
        <Button type="submit" className="h-11 px-5" disabled={!rating || save.isPending}>
          {mine ? t('reviews.update') : t('reviews.save')}
        </Button>
        {mine ? (
          <Button type="button" variant="ghost" className="h-11 px-4" onClick={() => remove.mutate()}>
            {t('reviews.remove')}
          </Button>
        ) : null}
      </div>
    </form>
  );
}

/** The average, who rated the recipe, and your own rating form. Shown with the recipe's engagement. */
export function Reviews({ recipeId, data }: { readonly recipeId: string; readonly data: Engagement }): ReactElement {
  const { t } = useTranslation();
  const mine = data.reviews.find((r: Review) => r.mine);
  return (
    <section aria-labelledby="reviews-heading" className="flex flex-col gap-3">
      <h2 id="reviews-heading" className="font-heading text-section">
        {t('reviews.title')}
      </h2>
      <p>
        {data.ratingValue === null
          ? t('reviews.none')
          : t(data.ratingCount === 1 ? 'reviews.summaryOne' : 'reviews.summaryOther', {
              value: data.ratingValue,
              count: data.ratingCount,
            })}
      </p>
      {data.canReview ? <ReviewForm key={mine?.date ?? 'new'} recipeId={recipeId} mine={mine} /> : null}
      <ul className="flex flex-col gap-2">
        {data.reviews
          .filter((r: Review) => r.text && !r.mine)
          .map((r: Review) => (
            <ReviewItem key={r.id} recipeId={recipeId} review={r} canReport={data.canEngage} />
          ))}
      </ul>
      {mine?.hidden ? <p className="text-small text-muted-foreground">{t('reviews.hidden')}</p> : null}
    </section>
  );
}

function ReviewItem({
  recipeId,
  review: r,
  canReport,
}: {
  readonly recipeId: string;
  readonly review: Review;
  readonly canReport: boolean;
}): ReactElement {
  const { t } = useTranslation();
  const [reporting, setReporting] = useState(false);
  return (
    <li className="flex flex-col gap-1 rounded-xl border bg-card p-4">
      <p className="flex items-center gap-2 text-small text-muted-foreground">
        <Stars value={r.rating} />
        <span className="sr-only">
          {t(r.rating === 1 ? 'reviews.starOne' : 'reviews.starOther', { count: r.rating })}
        </span>
        {r.author.handle ? (
          <Link
            to="/u/$handle"
            params={{ handle: r.author.handle }}
            className="rounded-sm font-semibold text-foreground underline outline-none focus-visible:ring-3 focus-visible:ring-ring"
          >
            {r.author.name}
          </Link>
        ) : (
          <span className="font-semibold text-foreground">{r.author.name}</span>
        )}
      </p>
      <p className="whitespace-pre-wrap break-words">{r.text}</p>
      {canReport ? (
        <Button type="button" variant="ghost" className="h-11 self-start px-3" onClick={() => setReporting(true)}>
          <IconFlag aria-hidden />
          {t('report.open')}
        </Button>
      ) : null}
      <ReportComment recipeId={recipeId} id={r.id} target="review" open={reporting} onOpenChange={setReporting} />
    </li>
  );
}
