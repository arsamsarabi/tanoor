import { IconArrowUp, IconBook2, IconPencil, IconPlus, IconShare, IconTrash } from '@tabler/icons-react';
import { lazy, type ReactElement, type ReactNode, Suspense } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';

// Lazy, like the app's dock, so its animation code stays out of the first bundle.
const Dock = lazy(() => import('@/components/smoothui/dock'));

const BUTTON_VARIANTS = ['default', 'secondary', 'outline', 'ghost', 'destructive', 'link'] as const;

function Demo({ name, children }: { readonly name: string; readonly children: ReactNode }): ReactElement {
  return (
    <div className="flex min-w-0 flex-col gap-4 rounded-xl border p-4">
      <h3 className="text-group">{name}</h3>
      {children}
    </div>
  );
}

/** Each `components/ui` component in its default, disabled and invalid states. Demo copy is literal sample text. */
export function ComponentStates(): ReactElement {
  const { t } = useTranslation();
  return (
    <div className="grid gap-6 md:grid-cols-2">
      <Demo name="Button">
        {BUTTON_VARIANTS.map((variant) => (
          <div key={variant} className="flex flex-wrap items-center gap-3">
            <Button variant={variant}>{variant}</Button>
            <Button variant={variant} disabled>
              {t('styleguide.disabled')}
            </Button>
          </div>
        ))}
        {/* Icons: Tabler outline at a 1.75 stroke, on actions only, hidden from screen readers beside a label. */}
        <div className="flex flex-wrap items-center gap-3">
          <Button className="h-11 px-4">
            <IconPencil aria-hidden />
            Edit
          </Button>
          <Button variant="outline" className="h-11 px-4">
            <IconShare aria-hidden />
            Share
          </Button>
          <Button variant="ghost" className="h-11 px-4">
            <IconTrash aria-hidden />
            Delete
          </Button>
          <Button variant="outline" className="h-11 px-4">
            <IconPlus aria-hidden />
            Add ingredient
          </Button>
          <Button variant="outline" className="size-11" aria-label="Move ingredient 1 up">
            <IconArrowUp aria-hidden />
          </Button>
        </div>
      </Demo>

      <Demo name="Input, Label">
        <div className="flex flex-col gap-2">
          <Label htmlFor="sg-input">Recipe name</Label>
          <Input id="sg-input" placeholder="Red lentil dal" />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="sg-input-disabled">{t('styleguide.disabled')}</Label>
          <Input id="sg-input-disabled" defaultValue="Red lentil dal" disabled />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="sg-input-invalid">{t('styleguide.invalid')}</Label>
          <Input id="sg-input-invalid" aria-invalid aria-describedby="sg-input-error" />
          <p id="sg-input-error" className="text-small text-destructive">
            Give the recipe a name.
          </p>
        </div>
      </Demo>

      <Demo name="Textarea">
        <div className="flex flex-col gap-2">
          <Label htmlFor="sg-textarea">Description</Label>
          <Textarea id="sg-textarea" placeholder="A weeknight dal." />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="sg-textarea-disabled">{t('styleguide.disabled')}</Label>
          <Textarea id="sg-textarea-disabled" defaultValue="A weeknight dal." disabled />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="sg-textarea-invalid">{t('styleguide.invalid')}</Label>
          <Textarea id="sg-textarea-invalid" aria-invalid aria-describedby="sg-textarea-error" />
          <p id="sg-textarea-error" className="text-small text-destructive">
            Keep it under 500 characters.
          </p>
        </div>
      </Demo>

      <Demo name="Select">
        <div className="flex flex-col gap-2">
          <Label htmlFor="sg-select">Cuisine</Label>
          <Select defaultValue="indian">
            <SelectTrigger id="sg-select" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent position="popper">
              <SelectItem value="indian">Indian</SelectItem>
              <SelectItem value="persian">Persian</SelectItem>
              <SelectItem value="italian" disabled>
                Italian
              </SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="sg-select-disabled">{t('styleguide.disabled')}</Label>
          <Select defaultValue="indian" disabled>
            <SelectTrigger id="sg-select-disabled" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent position="popper">
              <SelectItem value="indian">Indian</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="sg-select-invalid">{t('styleguide.invalid')}</Label>
          <Select>
            <SelectTrigger id="sg-select-invalid" className="w-full" aria-invalid>
              <SelectValue placeholder="Choose a cuisine" />
            </SelectTrigger>
            <SelectContent position="popper">
              <SelectItem value="indian">Indian</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </Demo>

      <Demo name="Checkbox, Radio group, Switch">
        <div className="flex flex-wrap gap-6">
          <div className="flex items-center gap-2">
            <Checkbox id="sg-check" />
            <Label htmlFor="sg-check">Vegan</Label>
          </div>
          <div className="flex items-center gap-2">
            <Checkbox id="sg-check-on" defaultChecked />
            <Label htmlFor="sg-check-on">Gluten-free</Label>
          </div>
          <div className="flex items-center gap-2">
            <Checkbox id="sg-check-disabled" disabled />
            <Label htmlFor="sg-check-disabled">{t('styleguide.disabled')}</Label>
          </div>
          <div className="flex items-center gap-2">
            <Checkbox id="sg-check-invalid" aria-invalid />
            <Label htmlFor="sg-check-invalid">{t('styleguide.invalid')}</Label>
          </div>
        </div>
        <Separator />
        <RadioGroup defaultValue="private" aria-label="Visibility">
          <div className="flex items-center gap-2">
            <RadioGroupItem id="sg-radio-private" value="private" />
            <Label htmlFor="sg-radio-private">Private</Label>
          </div>
          <div className="flex items-center gap-2">
            <RadioGroupItem id="sg-radio-unlisted" value="unlisted" />
            <Label htmlFor="sg-radio-unlisted">Unlisted</Label>
          </div>
          <div className="flex items-center gap-2">
            <RadioGroupItem id="sg-radio-public" value="public" disabled />
            <Label htmlFor="sg-radio-public">{t('styleguide.disabled')}</Label>
          </div>
        </RadioGroup>
        <Separator />
        <div className="flex flex-wrap gap-6">
          <div className="flex items-center gap-2">
            <Switch id="sg-switch" />
            <Label htmlFor="sg-switch">Off</Label>
          </div>
          <div className="flex items-center gap-2">
            <Switch id="sg-switch-on" defaultChecked />
            <Label htmlFor="sg-switch-on">On</Label>
          </div>
          <div className="flex items-center gap-2">
            <Switch id="sg-switch-disabled" disabled />
            <Label htmlFor="sg-switch-disabled">{t('styleguide.disabled')}</Label>
          </div>
        </div>
      </Demo>

      <Demo name="Alert">
        <Alert>
          <AlertTitle>Saved</AlertTitle>
          <AlertDescription>Your recipe is saved as version 3.</AlertDescription>
        </Alert>
        <Alert variant="destructive">
          <AlertTitle>Couldn't save</AlertTitle>
          <AlertDescription>Someone else changed this recipe. Reload to see their changes.</AlertDescription>
        </Alert>
      </Demo>

      <Demo name="Card">
        <Card>
          <CardHeader>
            <CardTitle>Red lentil dal</CardTitle>
            <CardDescription>40 min · Vegan</CardDescription>
          </CardHeader>
          <CardContent>A weeknight dal with a cumin and garlic tarka.</CardContent>
          <CardFooter>
            <Button variant="outline">Open</Button>
          </CardFooter>
        </Card>
      </Demo>

      <Demo name="Sheet, Alert dialog">
        <div className="flex flex-wrap gap-3">
          <Sheet>
            <SheetTrigger asChild>
              <Button variant="outline">Open sheet</Button>
            </SheetTrigger>
            <SheetContent closeLabel={t('styleguide.close')}>
              <SheetHeader>
                <SheetTitle>Share Red lentil dal</SheetTitle>
                <SheetDescription>Choose who can open this recipe.</SheetDescription>
              </SheetHeader>
            </SheetContent>
          </Sheet>
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button variant="destructive">Delete</Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Delete 'Red lentil dal'?</AlertDialogTitle>
                <AlertDialogDescription>This can't be undone.</AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Keep it</AlertDialogCancel>
                <AlertDialogAction variant="destructive">Delete</AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      </Demo>

      <Demo name="Dropdown menu, Avatar">
        <DropdownMenu>
          <DropdownMenuTrigger className="inline-flex size-11 items-center justify-center rounded-full outline-none focus-visible:ring-3 focus-visible:ring-ring">
            <Avatar>
              <AvatarFallback className="bg-secondary font-medium text-secondary-foreground">AL</AvatarFallback>
            </Avatar>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-56">
            <DropdownMenuLabel className="text-small text-foreground">Ada Lovelace</DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem>Preferences</DropdownMenuItem>
            <DropdownMenuItem disabled>{t('styleguide.disabled')}</DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuRadioGroup value="system">
              <DropdownMenuRadioItem value="system">System</DropdownMenuRadioItem>
              <DropdownMenuRadioItem value="light">Light</DropdownMenuRadioItem>
            </DropdownMenuRadioGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      </Demo>

      <Demo name="Tabs">
        <Tabs defaultValue="basics">
          <TabsList variant="line" className="w-full justify-start overflow-x-auto overflow-y-hidden p-1">
            {['Basics', 'Ingredients', 'Method', 'Details', 'Preview'].map((name: string) => (
              <TabsTrigger key={name} value={name.toLowerCase()} className="h-11 flex-none px-3 text-base">
                {name}
              </TabsTrigger>
            ))}
            <TabsTrigger value="disabled" disabled className="h-11 flex-none px-3 text-base">
              Disabled
            </TabsTrigger>
          </TabsList>
          <TabsContent value="basics" className="text-base">
            The active tab is underlined; the list scrolls sideways when it doesn't fit.
          </TabsContent>
        </Tabs>
      </Demo>

      <Demo name="Dock">
        {/* The app's dock floats; this one sits in the flow. Library points here to show the current page. */}
        <p className="text-small text-muted-foreground">
          Hover or Tab to New: it lifts onto the lavender pill and shows its name. Library is the current page.
        </p>
        <Suspense fallback={null}>
          <Dock
            label="Sample dock"
            className="mt-8 self-center"
            items={[
              { id: 'library', label: 'Library', icon: <IconBook2 aria-hidden />, to: '/styleguide' },
              { id: 'new', label: 'New', icon: <IconPlus aria-hidden />, to: '/recipes/new', primary: true },
            ]}
          />
        </Suspense>
      </Demo>
    </div>
  );
}
