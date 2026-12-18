import { IconFlag, IconThumbDown, IconThumbUp, IconTrash } from '@tabler/icons-react';
import { COMMENT_MAX, REPORT_REASONS } from '@tanoor/core/instance';
import { Link } from '@tanstack/react-router';
import { type ChangeEvent, type FormEvent, type ReactElement, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ApiError } from '@/api';
import { FormError } from '@/components';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Textarea } from '@/components/ui/textarea';
import {
  type Comment,
  type CommentReply,
  type Recipe,
  type ReportReason,
  useDeleteComment,
  useEngagement,
  useInstance,
  usePostComment,
  useReportComment,
  useReportReview,
  useSession,
  useVoteComment,
  useVoteRecipe,
  type Vote,
} from '@/hooks';
import { Reviews } from './Reviews';

const formatDate = (iso: string): string =>
  new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium' }).format(new Date(iso));

const isReason = (v: string): v is ReportReason => (REPORT_REASONS as readonly string[]).includes(v);

/** Up and down: pressing your current vote again takes it back. */
function VoteButtons({
  up,
  down,
  mine,
  label,
  disabled,
  onVote,
}: {
  readonly up: number;
  readonly down: number;
  readonly mine: Vote;
  readonly label: string;
  readonly disabled: boolean;
  readonly onVote: (v: Vote) => void;
}): ReactElement {
  const { t } = useTranslation();
  return (
    <fieldset className="m-0 flex min-w-0 items-center gap-1 border-0 p-0">
      <legend className="sr-only">{label}</legend>
      <Button
        type="button"
        variant="ghost"
        className="h-11 min-w-11 gap-1 px-3"
        aria-pressed={mine === 1}
        aria-label={t('comments.up')}
        disabled={disabled}
        onClick={() => onVote(mine === 1 ? 0 : 1)}
      >
        <IconThumbUp aria-hidden fill={mine === 1 ? 'currentColor' : 'none'} />
        <span aria-hidden>{up}</span>
      </Button>
      <Button
        type="button"
        variant="ghost"
        className="h-11 min-w-11 gap-1 px-3"
        aria-pressed={mine === -1}
        aria-label={t('comments.down')}
        disabled={disabled}
        onClick={() => onVote(mine === -1 ? 0 : -1)}
      >
        <IconThumbDown aria-hidden fill={mine === -1 ? 'currentColor' : 'none'} />
        <span aria-hidden>{down}</span>
      </Button>
    </fieldset>
  );
}

function CommentForm({
  recipeId,
  parentId,
  onDone,
}: {
  readonly recipeId: string;
  readonly parentId: string | null;
  readonly onDone?: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const post = usePostComment(recipeId);
  const [text, setText] = useState('');
  const id = `comment-${parentId ?? 'new'}`;
  const submit = (e: FormEvent): void => {
    e.preventDefault();
    if (!text.trim()) return;
    post.mutate(
      { text, parentId },
      {
        onSuccess: () => {
          setText('');
          onDone?.();
        },
      },
    );
  };
  const tooMany = post.error instanceof ApiError && post.error.status === 429;
  return (
    <form onSubmit={submit} className="flex flex-col gap-2">
      <Label htmlFor={id}>{parentId ? t('comments.replyLabel') : t('comments.label')}</Label>
      <Textarea
        id={id}
        value={text}
        rows={parentId ? 2 : 3}
        maxLength={COMMENT_MAX}
        onChange={(e: ChangeEvent<HTMLTextAreaElement>): void => setText(e.currentTarget.value)}
      />
      {post.isError ? <FormError message={tooMany ? t('comments.tooMany') : t('comments.postError')} /> : null}
      <div className="flex items-center gap-2">
        <Button type="submit" className="h-11 px-5" disabled={post.isPending || !text.trim()}>
          {post.isPending ? t('comments.posting') : parentId ? t('comments.reply') : t('comments.post')}
        </Button>
        {onDone ? (
          <Button type="button" variant="ghost" className="h-11 px-4" onClick={onDone}>
            {t('comments.cancel')}
          </Button>
        ) : null}
      </div>
    </form>
  );
}

export function ReportComment({
  recipeId,
  id,
  target = 'comment',
  open,
  onOpenChange,
}: {
  readonly recipeId: string;
  readonly id: string;
  readonly target?: 'comment' | 'review';
  readonly open: boolean;
  readonly onOpenChange: (o: boolean) => void;
}): ReactElement {
  const { t } = useTranslation();
  const commentReport = useReportComment(recipeId);
  const reviewReport = useReportReview(recipeId);
  const report = target === 'review' ? reviewReport : commentReport;
  const [reason, setReason] = useState<ReportReason | null>(null);
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="bottom" closeLabel={t('report.close')}>
        <SheetHeader>
          <SheetTitle>{t('comments.reportTitle')}</SheetTitle>
          <SheetDescription>{t('comments.reportIntro')}</SheetDescription>
        </SheetHeader>
        <form
          className="flex flex-col gap-4 px-4 pb-6"
          onSubmit={(e: FormEvent): void => {
            e.preventDefault();
            if (reason) report.mutate({ id, body: { reason, note: null } }, { onSuccess: () => onOpenChange(false) });
          }}
        >
          {report.isError ? (
            <FormError
              message={
                report.error instanceof ApiError && report.error.status === 429
                  ? t('report.tooMany')
                  : t('report.error')
              }
            />
          ) : null}
          <RadioGroup
            aria-label={t('report.reason')}
            value={reason ?? ''}
            onValueChange={(v: string): void => {
              if (isReason(v)) setReason(v);
            }}
            className="gap-1"
          >
            {REPORT_REASONS.map((r: ReportReason) => (
              <div key={r} className="flex min-h-11 items-center gap-3">
                <RadioGroupItem id={`report-${id}-${r}`} value={r} />
                <Label htmlFor={`report-${id}-${r}`} className="min-h-11 flex-1 items-center text-base">
                  {t(`report.reasons.${r}`)}
                </Label>
              </div>
            ))}
          </RadioGroup>
          <Button type="submit" className="h-11 self-start px-5" disabled={!reason || report.isPending}>
            {report.isPending ? t('report.sending') : t('report.send')}
          </Button>
        </form>
      </SheetContent>
    </Sheet>
  );
}

function CommentItem({
  recipeId,
  comment,
  canEngage,
  isReply,
}: {
  readonly recipeId: string;
  readonly comment: Comment | CommentReply;
  readonly canEngage: boolean;
  readonly isReply: boolean;
}): ReactElement {
  const { t } = useTranslation();
  const vote = useVoteComment(recipeId);
  const remove = useDeleteComment(recipeId);
  const [replying, setReplying] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [reporting, setReporting] = useState(false);
  const { author } = comment;
  const replies = 'replies' in comment ? comment.replies : [];
  return (
    <li className="flex flex-col gap-2">
      <div className="flex flex-col gap-1 rounded-xl border bg-card p-4">
        <p className="text-small text-muted-foreground">
          {author.handle ? (
            <Link
              to="/u/$handle"
              params={{ handle: author.handle }}
              className="rounded-sm font-semibold text-foreground underline outline-none focus-visible:ring-3 focus-visible:ring-ring"
            >
              {author.name}
            </Link>
          ) : (
            <span className="font-semibold text-foreground">{author.name}</span>
          )}
          {comment.byOwner ? ` · ${t('comments.byOwner')}` : ''} · {formatDate(comment.dateCreated)}
        </p>
        {comment.hidden ? <p className="text-small text-muted-foreground">{t('comments.hidden')}</p> : null}
        <p className="whitespace-pre-wrap break-words">{comment.text}</p>
        <div className="flex flex-wrap items-center gap-1">
          <VoteButtons
            up={comment.upvoteCount}
            down={comment.downvoteCount}
            mine={comment.myVote}
            label={t('comments.votes')}
            disabled={!canEngage || comment.mine || vote.isPending}
            onVote={(value: Vote): void => vote.mutate({ id: comment.id, value })}
          />
          {canEngage && !isReply ? (
            <Button type="button" variant="ghost" className="h-11 px-3" onClick={() => setReplying(true)}>
              {t('comments.reply')}
            </Button>
          ) : null}
          {canEngage && !comment.mine ? (
            <Button type="button" variant="ghost" className="h-11 px-3" onClick={() => setReporting(true)}>
              <IconFlag aria-hidden />
              {t('report.open')}
            </Button>
          ) : null}
          {comment.canDelete ? (
            <Button type="button" variant="ghost" className="h-11 px-3" onClick={() => setDeleting(true)}>
              <IconTrash aria-hidden />
              {t('comments.delete')}
            </Button>
          ) : null}
        </div>
        {replying ? <CommentForm recipeId={recipeId} parentId={comment.id} onDone={() => setReplying(false)} /> : null}
      </div>
      {replies.length > 0 ? (
        <ul className="ml-4 flex flex-col gap-2 border-l pl-4 md:ml-8">
          {replies.map((r: CommentReply) => (
            <CommentItem key={r.id} recipeId={recipeId} comment={r} canEngage={canEngage} isReply />
          ))}
        </ul>
      ) : null}
      <ReportComment recipeId={recipeId} id={comment.id} open={reporting} onOpenChange={setReporting} />
      <AlertDialog open={deleting} onOpenChange={setDeleting}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('comments.deleteTitle')}</AlertDialogTitle>
            <AlertDialogDescription>
              {isReply ? t('comments.deleteBody') : t('comments.deleteBodyWithReplies')}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="h-11 px-4">{t('comments.keep')}</AlertDialogCancel>
            <AlertDialogAction variant="destructive" className="h-11 px-4" onClick={() => remove.mutate(comment.id)}>
              <IconTrash aria-hidden />
              {t('comments.delete')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </li>
  );
}

/**
 * Votes and comments on a shared recipe. Only on instances with social turned on and recipes that can take
 * them; for anything else the server answers 404 or 403 and nothing is shown.
 */
export function Comments({ recipe }: { readonly recipe: Recipe }): ReactElement | null {
  const { t } = useTranslation();
  const social = Boolean(useInstance().data?.social);
  const signedIn = Boolean(useSession().data);
  const engagement = useEngagement(recipe.id, social && recipe.visibility !== 'private');
  const voteRecipe = useVoteRecipe(recipe.id);
  const data = engagement.data;
  if (!data) return null;
  const canVote = data.canEngage && !recipe.isOwner;
  return (
    <section aria-labelledby="comments-heading" className="mt-10 flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="comments-heading" className="font-heading text-section">
          {t('comments.title')}
        </h2>
        {recipe.isOwner ? null : (
          <VoteButtons
            up={data.upvoteCount}
            down={data.downvoteCount}
            mine={data.myVote}
            label={t('comments.recipeVotes')}
            disabled={!canVote || voteRecipe.isPending}
            onVote={(v: Vote): void => voteRecipe.mutate(v)}
          />
        )}
      </div>
      <Reviews recipeId={recipe.id} data={data} />
      {data.canEngage ? (
        <CommentForm recipeId={recipe.id} parentId={null} />
      ) : (
        <p className="text-small text-muted-foreground">
          {signedIn ? t('comments.cannotEngage') : t('comments.signIn')}
        </p>
      )}
      {data.comments.length === 0 ? (
        <p className="text-muted-foreground">{t('comments.empty')}</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {data.comments.map((c: Comment) => (
            <CommentItem key={c.id} recipeId={recipe.id} comment={c} canEngage={data.canEngage} isReply={false} />
          ))}
        </ul>
      )}
    </section>
  );
}
