// Which part of the shop a thing is in, guessed from its name so a list can be grouped. Worked out on screen
// and never stored: a wrong guess only puts a line under another heading.
import { normalise } from './on-hand';

/** In the order a list shows them. */
export const AISLES = ['produce', 'bakery', 'dairy', 'meat', 'frozen', 'cupboard', 'other'] as const;
export type Aisle = (typeof AISLES)[number];

const words = (text: string): string[] => text.trim().split(/\s+/);

// shortcut: English words only, anything else is "other"; store a chosen aisle if people need to correct it.
// Phrases and words that decide wherever they stand, checked before the last word.
const ANYWHERE: ReadonlyArray<readonly [Aisle, readonly string[]]> = [
  ['frozen', ['frozen', 'ice cream']],
  [
    'cupboard',
    [
      ...words('canned tinned dried stock broth sauce paste powder puree passata oil vinegar syrup seeds flakes'),
      'coconut milk',
      'coconut cream',
      'peanut butter',
      'almond butter',
      'black pepper',
      'white pepper',
      'cayenne pepper',
      'tomato puree',
      'cream of tartar',
    ],
  ],
];

const LAST_WORD: ReadonlyArray<readonly [Aisle, readonly string[]]> = [
  [
    'produce',
    words(`apple apricot asparagus aubergine avocado banana basil bean beetroot berry blueberry broccoli cabbage
      carrot cauliflower celery chilli chive cilantro coriander courgette cucumber dill eggplant fennel fig garlic
      ginger grape kale leek lemon lettuce lime mango melon mint mushroom onion orange parsley parsnip peach pear
      pepper pineapple plum potato pumpkin radish raspberry rhubarb rocket rosemary sage scallion shallot spinach
      sprout squash strawberry sweetcorn thyme tomato watercress zucchini`),
  ],
  ['bakery', words('bagel baguette bread brioche bun ciabatta croissant naan pitta pastry roll tortilla wrap')],
  [
    'dairy',
    words(`butter buttermilk cheddar cheese cream creme curd egg feta ghee halloumi margarine mascarpone milk
      mozzarella paneer parmesan ricotta yoghurt yogurt`),
  ],
  [
    'meat',
    words(`anchovy bacon beef chicken chorizo cod crab duck fillet fish ham haddock lamb meat mince mussel pork
      prawn salami salmon sausage shrimp squid steak thigh tofu trout tuna turkey venison breast wing`),
  ],
  [
    'cupboard',
    words(`almond baking chickpea chocolate cinnamon cocoa coffee couscous cumin flour honey jam lentil
      mayonnaise mustard noodle nut nutmeg oat paprika pasta peanut raisin rice salt soda spaghetti stock sugar
      tea turmeric vanilla walnut water wine yeast quinoa breadcrumb ketchup`),
  ],
];

const singular = (word: string): string[] => [
  word,
  word.replace(/ies$/, 'y'),
  word.replace(/es$/, ''),
  word.replace(/s$/, ''),
];

export function aisleOf(name: string): Aisle {
  const spaced = ` ${normalise(name)} `;
  const anywhere = ANYWHERE.find(([, list]) => list.some((w) => spaced.includes(` ${w} `)));
  if (anywhere) return anywhere[0];
  const last = singular(spaced.trim().split(' ').at(-1) ?? '');
  return LAST_WORD.find(([, list]) => last.some((w) => list.includes(w)))?.[0] ?? 'other';
}
