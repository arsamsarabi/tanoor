import { IconMinus, IconPlus } from '@tabler/icons-react';
import type { ChangeEvent, ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { TextField } from '@/components';
import { Button } from '@/components/ui/button';
import { stepAmount } from '@/services/shopping';

/** An item's amount, with − and +, and its unit. */
export function AmountFields({
  amount,
  unit,
  error,
  onAmount,
  onUnit,
}: {
  readonly amount: string;
  readonly unit: string;
  readonly error: string | undefined;
  readonly onAmount: (amount: string) => void;
  readonly onUnit: (unit: string) => void;
}): ReactElement {
  const { t } = useTranslation();
  return (
    <>
      <div className="flex items-start gap-2">
        <Button
          type="button"
          variant="outline"
          className="mt-6 size-11 shrink-0"
          aria-label={t('shopping.item.less')}
          onClick={(): void => onAmount(stepAmount(amount, -1))}
        >
          <IconMinus aria-hidden />
        </Button>
        <div className="min-w-0 flex-1">
          <TextField
            label={t('shopping.item.amount')}
            value={amount}
            error={error}
            onChange={(e: ChangeEvent<HTMLInputElement>): void => onAmount(e.target.value)}
          />
        </div>
        <Button
          type="button"
          variant="outline"
          className="mt-6 size-11 shrink-0"
          aria-label={t('shopping.item.more')}
          onClick={(): void => onAmount(stepAmount(amount, 1))}
        >
          <IconPlus aria-hidden />
        </Button>
      </div>
      <TextField
        label={t('shopping.item.unit')}
        value={unit}
        maxLength={40}
        onChange={(e: ChangeEvent<HTMLInputElement>): void => onUnit(e.target.value)}
      />
    </>
  );
}
