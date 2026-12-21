import type { Allergen, AssistantIntent, Diet, Mood } from '../../../shared/types.ts';
import { ALLERGEN_WORDS, KNOWN_MISSING, MOOD_WORDS, messageWords, stem, type Vocabulary } from './vocabulary.ts';

/** What one message says. Merged into the running conversation intent by `applyTurn`. */
export interface TurnSignals {
  maxTotal: number | null;
  minTotal: number | null;
  servings: number | null;
  moods: Mood[];
  avoidMoods: Mood[];
  keywords: string[];
  excludeWords: string[];
  missingFoods: string[];
  wantProtein: boolean;
  diet: Diet;
  noOnionGarlic: boolean;
  glutenFree: boolean;
  allergies: Allergen[];
  action: 'cheaper' | 'different' | null;
}

export const EMPTY_INTENT: AssistantIntent = {
  maxTotal: null, minTotal: null, servings: 1, moods: [], avoidMoods: [], keywords: [], excludeWords: [],
  wantProtein: false, diet: 'any', noOnionGarlic: false, glutenFree: false, allergies: [],
};

const NEG = "(?:no|not|non|without|avoid|less|nothing|don'?t want|dont want|hate|skip|except)[\\s-]+(?:any(?:thing)?\\s+|too\\s+|very\\s+|so\\s+|that\\s+)?";
const num = (s: string) => Number(s.replace(/,/g, ''));
const NUMBER_WORDS: Record<string, number> = { two: 2, three: 3, four: 4, five: 5, six: 6 };

function parseMoney(t: string): { max: number | null; min: number | null; perPerson: boolean } {
  const perPerson = /\b(each|per (?:person|head))\b/.test(t);
  const cur = '(?:₹|rs\\.?|inr|rupees)?\\s*';
  const n = '(\\d[\\d,]*)';
  const notUnit = '(?!\\s*(?:g|gm|gms|grams?|kcal|cal|calories|min|mins|minutes|people|persons|friends|of us|%|\\d))';

  const range = t.match(new RegExp(`(?:between\\s+)?${cur}${n}\\s*(?:-|–|to|and)\\s*${cur}${n}${notUnit}`));
  if (range && num(range[1]!) >= 10 && num(range[1]!) < num(range[2]!)) return { min: num(range[1]!), max: num(range[2]!), perPerson };

  const above = t.match(new RegExp(`\\b(?:above|over|more than|at least|minimum)\\s+${cur}${n}${notUnit}`));
  const found =
    t.match(new RegExp(`(?:₹|\\brs\\.?|\\binr)\\s*${n}`)) ??
    t.match(new RegExp(`${n}\\s*(?:₹|/-|rs\\b|rupees?\\b|bucks\\b)`)) ??
    t.match(new RegExp(`${n}\\s*(?:each|per (?:person|head))\\b`)) ??
    t.match(new RegExp(`\\b(?:under|below|within|less than|max(?:imum)?|up ?to|around|about|budget(?: is| of)?|have|only|got|in)\\s+${cur}${n}${notUnit}`)) ??
    t.match(/^\s*(\d{2,5})\s*$/);
  if (above) return { min: num(above[1]!), max: null, perPerson };
  return { min: null, max: found ? num(found[1]!) : null, perPerson };
}

function parseServings(t: string): number | null {
  const count = '(\\d{1,2}|two|three|four|five|six)';
  const val = (s: string) => NUMBER_WORDS[s] ?? Number(s);
  const friends = t.match(new RegExp(`\\bme and (?:my )?${count} friends?\\b`));
  if (friends) return Math.min(20, val(friends[1]!) + 1);
  const people = t.match(new RegExp(`\\b${count} (?:people|persons|friends|of us)\\b`)) ?? t.match(/\bfor (two|three|four|five|six)\b/);
  if (!people) return null;
  const n = val(people[1]!);
  return n >= 1 && n <= 20 ? n : null;
}

export function parseMessage(message: string, vocab: Vocabulary): TurnSignals {
  const t = message.toLowerCase().replace(/[’‘]/g, "'").replace(/\s+/g, ' ').trim();

  const moods: Mood[] = [];
  const avoidMoods: Mood[] = [];
  for (const [mood, pattern] of Object.entries(MOOD_WORDS) as [Mood, string][]) {
    if (new RegExp(`${NEG}(?:${pattern})\\b`).test(t)) avoidMoods.push(mood);
    else if (new RegExp(`\\b(?:${pattern})\\b`).test(t)) moods.push(mood);
  }

  // Allergies: "allergic to X", "X allergy", "lactose intolerant", "no X", "X-free".
  const allergies = new Set<Allergen>();
  const denies = /\b(?:not allergic|no (?:food )?allerg(?:y|ies))\b/.test(t);
  const declares = !denies && /\b(allerg(?:y|ic|ies)|intoleran(?:t|ce)|coeliac|celiac)\b/.test(t);
  let scan = t;
  for (const [re, ids] of ALLERGEN_WORDS) {
    const w = re.source.replace(/^\\b|\\b$/g, '');
    const excluded = new RegExp(`(?:${NEG}(?:${w})\\b|\\b(?:${w})[\\s-]?(?:free|less)\\b)`).test(scan);
    if ((declares && re.test(scan)) || excluded) ids.forEach((a) => allergies.add(a));
    // Remove matched words so "peanuts" does not also match the generic "nuts" rule.
    scan = scan.replace(new RegExp(re.source, 'g'), ' ');
  }
  const glutenFree = allergies.delete('gluten');

  let diet: Diet = 'any';
  if (/\bjain\b/.test(t)) diet = 'jain';
  else if (/\bvegan\b/.test(t) && !new RegExp(`${NEG}vegan`).test(t)) diet = 'vegan';

  const tokens = new Set(messageWords(t));
  const excludeWords = [...vocab.content].filter((w) => new RegExp(`${NEG}${w}(?:s|es)?\\b`).test(t));
  const keywords = [...vocab.search].filter((w) => tokens.has(w) && !excludeWords.includes(w));
  // "soy allergy" names an ingredient to avoid, not a craving.
  const avoidedByAllergy = (w: string) => ALLERGEN_WORDS.some(([re, ids]) => re.test(w) && ids.some((a) => allergies.has(a)));

  const { max, min, perPerson } = parseMoney(t);
  const servings = parseServings(t);
  const times = perPerson && servings ? servings : 1;

  return {
    maxTotal: max === null ? null : max * times,
    minTotal: min === null ? null : min * times,
    servings,
    moods, avoidMoods,
    keywords: keywords.filter((w) => !avoidedByAllergy(w)),
    excludeWords,
    missingFoods: [...new Set([...t.matchAll(KNOWN_MISSING)].map((m) => m[1]!))].filter((w) => !vocab.search.has(stem(w)) && !avoidedByAllergy(w)),
    wantProtein: /\bprotein\b/.test(t) && !new RegExp(`${NEG}protein`).test(t),
    diet,
    noOnionGarlic: /\b(?:no|without|avoid) (?:any )?(?:onions?|garlic)\b/.test(t) || /\bsatvik\b/.test(t),
    glutenFree,
    allergies: [...allergies],
    action: /\b(cheaper|cheapest|less expensive|lower price|too (?:expensive|costly|much money)|sasta|saste)\b/.test(t)
      ? 'cheaper'
      : /\b(different|something else|anything else|another|other options|more options|show (?:me )?more|kuch aur)\b/.test(t) ? 'different' : null,
  };
}

export const hasSignals = (s: TurnSignals) =>
  s.maxTotal !== null || s.minTotal !== null || s.servings !== null || s.wantProtein || s.diet !== 'any' || s.noOnionGarlic || s.glutenFree || s.action !== null ||
  [s.moods, s.avoidMoods, s.keywords, s.excludeWords, s.missingFoods, s.allergies].some((a) => a.length > 0);

const union = <T>(a: T[], b: T[]) => [...new Set([...a, ...b])];

/** Fold a message into the conversation. New cravings replace old ones; safety constraints only accumulate. */
export function applyTurn(prev: AssistantIntent, s: TurnSignals): AssistantIntent {
  const newCraving = s.moods.length > 0 || s.keywords.length > 0 || s.missingFoods.length > 0;
  const newMoney = s.maxTotal !== null || s.minTotal !== null;
  return {
    maxTotal: newMoney ? s.maxTotal : prev.maxTotal,
    minTotal: newMoney ? s.minTotal : prev.minTotal,
    servings: s.servings ?? prev.servings,
    moods: newCraving ? s.moods : prev.moods.filter((m) => !s.avoidMoods.includes(m)),
    avoidMoods: union(prev.avoidMoods, s.avoidMoods).filter((m) => !s.moods.includes(m)),
    keywords: newCraving ? s.keywords : prev.keywords.filter((k) => !s.excludeWords.includes(k)),
    excludeWords: union(prev.excludeWords, s.excludeWords).filter((w) => !s.keywords.includes(w)),
    wantProtein: s.wantProtein || (prev.wantProtein && !newCraving),
    diet: s.diet !== 'any' ? s.diet : prev.diet,
    noOnionGarlic: prev.noOnionGarlic || s.noOnionGarlic,
    glutenFree: prev.glutenFree || s.glutenFree,
    allergies: union(prev.allergies, s.allergies),
  };
}
