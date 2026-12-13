// SmoothUI Animated File Upload (https://smoothui.dev), installed with `shadcn add @smoothui/animated-file-upload`
// and adapted for Tanoor: one photo at a time handed straight to the caller (no file list: the picker shows the
// photo instead), copy from props for i18n, Tabler icons, our motion tokens, and a compact button form for
// tight places such as a recipe step.
import { IconPhotoPlus, IconUpload } from '@tabler/icons-react';
import { AnimatePresence, m, useReducedMotion } from 'motion/react';
import { type ChangeEvent, type DragEvent, type KeyboardEvent, type ReactElement, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { springSoft } from '@/lib/motion';
import { cn } from '@/lib/utils';

export interface FileUploadProps {
  readonly accept: string;
  /** The control's name: what choosing a file does, such as "Choose a cover photo". */
  readonly label: string;
  /** Shown under the label in the drop zone: accepted types and size. */
  readonly hint?: string;
  /** A name for the hidden file input itself, where a test or a script fills it. */
  readonly inputLabel?: string;
  /** Shown while a file is dragged over the zone. */
  readonly dropLabel?: string;
  readonly disabled?: boolean;
  /** A button instead of a drop zone. */
  readonly compact?: boolean;
  readonly className?: string;
  readonly onFile: (file: File) => void;
}

export function FileUpload({
  accept,
  label,
  hint,
  inputLabel,
  dropLabel,
  disabled = false,
  compact = false,
  className,
  onFile,
}: FileUploadProps): ReactElement {
  const reduce = useReducedMotion();
  const input = useRef<HTMLInputElement>(null);
  const depth = useRef(0);
  const [over, setOver] = useState(false);
  const browse = (): void => {
    if (!disabled) input.current?.click();
  };
  const take = (files: FileList | null): void => {
    const [file] = files ? Array.from(files) : [];
    if (file && !disabled) onFile(file);
  };
  // The control (zone or button) owns the name and keyboard; this input is only clicked through the ref.
  const picker = (
    <input
      ref={input}
      type="file"
      accept={accept}
      aria-hidden="true"
      aria-label={inputLabel}
      tabIndex={-1}
      className="sr-only"
      disabled={disabled}
      onChange={(e: ChangeEvent<HTMLInputElement>): void => {
        take(e.currentTarget.files);
        e.currentTarget.value = '';
      }}
    />
  );

  if (compact)
    return (
      <>
        {picker}
        <Button
          type="button"
          variant="outline"
          className={cn('h-11 px-4', className)}
          disabled={disabled}
          onClick={browse}
        >
          <IconPhotoPlus aria-hidden />
          {label}
        </Button>
      </>
    );

  const drag = (e: DragEvent, by: 1 | -1 | 0): void => {
    e.preventDefault();
    if (disabled || by === 0) return;
    depth.current = Math.max(0, depth.current + by);
    setOver(depth.current > 0);
  };
  return (
    <div className={cn('w-full', className)}>
      {picker}
      <m.div
        role="button"
        tabIndex={disabled ? -1 : 0}
        aria-label={label}
        aria-disabled={disabled || undefined}
        animate={reduce ? undefined : { scale: over ? 1.02 : 1 }}
        transition={springSoft}
        onClick={browse}
        onKeyDown={(e: KeyboardEvent): void => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            browse();
          }
        }}
        onDragEnter={(e: DragEvent): void => drag(e, 1)}
        onDragLeave={(e: DragEvent): void => drag(e, -1)}
        onDragOver={(e: DragEvent): void => drag(e, 0)}
        onDrop={(e: DragEvent): void => {
          e.preventDefault();
          depth.current = 0;
          setOver(false);
          take(e.dataTransfer.files);
        }}
        className={cn(
          'flex cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed px-6 py-10 text-center outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring',
          over ? 'border-ring bg-muted' : 'border-input hover:bg-muted',
          disabled && 'pointer-events-none opacity-50',
        )}
      >
        <m.span
          aria-hidden="true"
          animate={reduce ? undefined : over ? { scale: 1.15, y: -4 } : { scale: 1, y: 0 }}
          transition={springSoft}
          className="mb-2 text-muted-foreground"
        >
          <IconUpload className="size-10" stroke={1.5} />
        </m.span>
        <AnimatePresence initial={false} mode="wait">
          <m.span
            key={over ? 'drop' : 'idle'}
            initial={reduce ? false : { opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduce ? undefined : { opacity: 0, y: -4 }}
            transition={{ duration: 0.15 }}
            className="font-medium"
          >
            {over && dropLabel ? dropLabel : label}
          </m.span>
        </AnimatePresence>
        {hint ? <span className="text-small text-muted-foreground">{hint}</span> : null}
      </m.div>
    </div>
  );
}
