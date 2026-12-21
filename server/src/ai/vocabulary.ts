import type { Allergen, Dish, Mood } from '../../../shared/types.ts';

/** Words (English plus common Hinglish) that signal each craving. */
export const MOOD_WORDS: Record<Mood, string> = {
  comfort: 'comfort(?:ing)?|cozy|cosy|homely|home[- ]style|ghar jaisa|warm(?:ing)?|sad|stressed|tired',
  spicy: 'spicy|spice|chatpata|teekha|tikha|fiery|masaledar|mirchi',
  sweet: 'sweet|dessert|meetha|mithai|sugary',
  healthy: 'healthy|healthier|nutritious|clean eating|diet food|gym',
  filling: 'filling|heavy|hungry|starving|big meal|full meal|pet bhar|bhook',
  light: 'light|snack|snacks|halka|quick bite|munchies',
  street: 'street food|street[- ]style|street|chaat',
  traditional: 'traditional|desi|authentic|classic indian',
};

export const ALLERGEN_WORDS: [RegExp, Allergen[]][] = [
  [/\b(dairy|milk|lactose)\b/, ['dairy']],
  [/\b(gluten|wheat|coeliac|celiac)\b/, ['gluten']],
  [/\b(peanuts?|groundnuts?)\b/, ['peanuts']],
  [/\b(tree[- ]nuts?|cashews?|almonds?|walnuts?|pistachios?)\b/, ['tree-nuts']],
  [/\bnuts?\b/, ['peanuts', 'tree-nuts']],
  [/\b(soy|soya)\b/, ['soy']],
  [/\b(sesame|til)\b/, ['sesame']],
  [/\bmustard\b/, ['mustard']],
];

/** Foods students ask for that the demo menus do not have, so the assistant can say so. */
export const KNOWN_MISSING = /\b(pizza|burger|pasta|sushi|shawarma|maggi|fries|tacos?|ramen|ice ?cream|cake|pani ?puri|vada pav)s?\b/g;

/** Too generic to name a dish, or already understood as a craving (see MOOD_WORDS). */
const STOP = new Set(['snack', 'sweet', 'dessert', 'mithai', 'spicy', 'filling', 'light', 'comfort', 'veg', 'steamed', 'mini', 'pc', 'hot', 'with', 'and', 'bowl', 'masala', 'food', 'healthy', 'street', 'protein', 'grilled', 'seasonal', 'north', 'south', 'indian', 'cold', '100', 'chaat', 'indo']);

/** Lower-case and strip a plural "s", so "momos" matches "momo". */
export const stem = (w: string) => (w.length > 3 && w.endsWith('s') && !w.endsWith('ss') ? w.slice(0, -1) : w);
const words = (s: string) => s.toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\b(south|north) indian\b/g, '$1-indian').split(/\s+/).filter(Boolean).map(stem);

/** What a dish is called: name, search words, cuisine. Used to find dishes. */
export const searchWords = (d: Dish) => new Set([...words(d.name), ...d.keywords.flatMap(words), ...words(d.cuisine)]);
/** Everything in it as well. Used to exclude dishes ("no paneer"). */
export const contentWords = (d: Dish) =>
  new Set([...searchWords(d), ...[...d.ingredients.main, ...d.ingredients.secondary, ...d.ingredients.sauces].flatMap(words)]);

export function vocabulary(dishes: Dish[]) {
  const usable = (w: string) => w.length > 2 && !STOP.has(w);
  return {
    search: new Set(dishes.flatMap((d) => [...searchWords(d)]).filter(usable)),
    content: new Set(dishes.flatMap((d) => [...contentWords(d)]).filter(usable)),
  };
}
export type Vocabulary = ReturnType<typeof vocabulary>;
export const messageWords = words;
