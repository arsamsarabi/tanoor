import { IconFileTypePdf } from '@tabler/icons-react';
import { type ChangeEvent, type ReactElement, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FormError } from '@/components';
import { SettingsCard } from '@/components/settings-card';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { pagesItems, useCollections, useMakeCookbook, useRecipes } from '@/hooks';
import { COOKBOOK_MAX_RECIPES, CookbookError, type CookbookRequest, canMakeCookbook } from '@/services';

type Kind = CookbookRequest['source']['kind'];

/** A styled PDF of recipes you choose: your library, a collection, or a hand-picked list. */
export function CookbookSection(): ReactElement {
  const { t } = useTranslation();
  const id = useId();
  const make = useMakeCookbook();
  const collections = useCollections();
  const [title, setTitle] = useState(t('preferences.cookbook.defaultTitle'));
  const [kind, setKind] = useState<Kind>('library');
  const [collectionId, setCollectionId] = useState('');
  const [picked, setPicked] = useState<readonly string[]>([]);
  const [photos, setPhotos] = useState(true);
  const [notes, setNotes] = useState(true);
  const [size, setSize] = useState<CookbookRequest['size']>('A4');
  const library = useRecipes();
  const recipes = pagesItems(library.data);

  const request: CookbookRequest = {
    source:
      kind === 'collection' ? { kind, collectionId } : kind === 'recipes' ? { kind, ids: picked } : { kind: 'library' },
    title,
    photos,
    notes,
    size,
  };
  const toggle = (recipeId: string, on: boolean): void =>
    setPicked((now: readonly string[]) => (on ? [...now, recipeId] : now.filter((x: string) => x !== recipeId)));
  const error =
    make.error instanceof CookbookError && make.error.message ? make.error.message : t('preferences.cookbook.error');

  return (
    <SettingsCard title={t('preferences.cookbook.title')} description={t('preferences.cookbook.body')}>
      {make.isError ? <FormError message={error} /> : null}
      <div className="flex flex-col gap-2">
        <Label htmlFor={`${id}-title`}>{t('preferences.cookbook.titleLabel')}</Label>
        <Input
          id={`${id}-title`}
          maxLength={100}
          value={title}
          onChange={(e: ChangeEvent<HTMLInputElement>): void => setTitle(e.target.value)}
        />
      </div>
      <fieldset className="flex flex-col gap-3">
        <legend className="mb-1 text-small font-medium">{t('preferences.cookbook.sourceLabel')}</legend>
        <RadioGroup value={kind} onValueChange={(v: string): void => setKind(v as Kind)}>
          {(['library', 'collection', 'recipes'] as const).map((k: Kind) => (
            <div key={k} className="flex items-center gap-3">
              <RadioGroupItem id={`${id}-${k}`} value={k} />
              <Label htmlFor={`${id}-${k}`}>{t(`preferences.cookbook.source.${k}`)}</Label>
            </div>
          ))}
        </RadioGroup>
      </fieldset>
      {kind === 'collection' ? (
        <div className="flex flex-col gap-2">
          <Label htmlFor={`${id}-collection`}>{t('preferences.cookbook.collection')}</Label>
          <Select value={collectionId} onValueChange={setCollectionId}>
            <SelectTrigger id={`${id}-collection`}>
              <SelectValue placeholder={t('preferences.cookbook.collectionPlaceholder')} />
            </SelectTrigger>
            <SelectContent>
              {(collections.data ?? []).map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      ) : null}
      {kind === 'recipes' ? (
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 text-small font-medium">
            {t(`preferences.cookbook.pickCount${picked.length === 1 ? 'One' : 'Other'}`, {
              count: picked.length,
              max: COOKBOOK_MAX_RECIPES,
            })}
          </legend>
          <ul className="flex max-h-72 flex-col gap-2 overflow-y-auto rounded-lg border p-3">
            {recipes.map((r) => (
              <li key={r.id} className="flex items-center gap-3">
                <Checkbox
                  id={`${id}-r-${r.id}`}
                  checked={picked.includes(r.id)}
                  disabled={!picked.includes(r.id) && picked.length >= COOKBOOK_MAX_RECIPES}
                  onCheckedChange={(v: boolean | 'indeterminate'): void => toggle(r.id, v === true)}
                />
                <Label htmlFor={`${id}-r-${r.id}`}>{r.name}</Label>
              </li>
            ))}
            {library.isSuccess && recipes.length === 0 ? (
              <li className="text-small text-muted-foreground">{t('preferences.cookbook.noRecipes')}</li>
            ) : null}
          </ul>
          {library.hasNextPage ? (
            <Button
              type="button"
              variant="outline"
              className="self-start"
              disabled={library.isFetchingNextPage}
              onClick={(): void => void library.fetchNextPage()}
            >
              {t('preferences.cookbook.loadMore')}
            </Button>
          ) : null}
        </fieldset>
      ) : null}
      <div className="flex items-start gap-3">
        <Checkbox
          id={`${id}-photos`}
          className="mt-0.5"
          checked={photos}
          onCheckedChange={(v: boolean | 'indeterminate'): void => setPhotos(v === true)}
        />
        <Label htmlFor={`${id}-photos`}>{t('preferences.cookbook.photos')}</Label>
      </div>
      <div className="flex items-start gap-3">
        <Checkbox
          id={`${id}-notes`}
          className="mt-0.5"
          checked={notes}
          onCheckedChange={(v: boolean | 'indeterminate'): void => setNotes(v === true)}
        />
        <Label htmlFor={`${id}-notes`}>{t('preferences.cookbook.notes')}</Label>
      </div>
      <div className="flex flex-col gap-2 sm:max-w-48">
        <Label htmlFor={`${id}-size`}>{t('preferences.cookbook.size')}</Label>
        <Select value={size} onValueChange={(v: string): void => setSize(v as CookbookRequest['size'])}>
          <SelectTrigger id={`${id}-size`}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="A4">A4</SelectItem>
            <SelectItem value="LETTER">Letter</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <div className="flex flex-col items-start gap-2">
        <Button
          type="button"
          className="h-11 px-6"
          disabled={!canMakeCookbook(request) || make.isPending}
          onClick={(): void => make.mutate(request)}
        >
          <IconFileTypePdf aria-hidden />
          {make.isPending ? t('preferences.cookbook.making') : t('preferences.cookbook.make')}
        </Button>
        <p className="text-small text-muted-foreground">
          {t('preferences.cookbook.hint', { max: COOKBOOK_MAX_RECIPES })}
        </p>
      </div>
    </SettingsCard>
  );
}
