import type { AssistantContext, AssistantIntent, AssistantReply, BudgetSummary, Diet, Dish, Mood, Restaurant, Student } from '../../../shared/types.ts';
import { allergenLabel, dietLabel, moodLabel, rupees } from '../../../shared/labels.ts';
import { EMPTY_INTENT, applyTurn, hasSignals, parseMessage, type TurnSignals } from './intent.ts';
import { wordingIsFaithful, type LlmProvider, type LlmSignals } from './llm.ts';
import { recommend, type RecommendResult } from './recommend.ts';
import { stem, vocabulary, type Vocabulary } from './vocabulary.ts';

export interface AssistantDeps {
  dishes: Dish[];
  restaurantOf: (id: string) => Restaurant;
  llm: LlmProvider | null;
  log?: (message: string) => void;
}

/** Choices made with the on-screen controls rather than typed. */
export interface AssistantControls { maxTotal?: number; minTotal?: number; moods?: Mood[]; diet?: Diet; noOnionGarlic?: boolean; glutenFree?: boolean }

const union = <T>(a: T[], b: T[]) => [...new Set([...a, ...b])];

/** Rules win on money; safety constraints are the union of both readers, so the LLM can add one but never drop one. */
function mergeLlm(rules: TurnSignals, llm: LlmSignals, vocab: Vocabulary): TurnSignals {
  const known = (list: string[], set: Set<string>) => list.map((w) => stem(w.toLowerCase().trim())).filter((w) => set.has(w));
  const excludeWords = union(rules.excludeWords, known(llm.exclude_food_words, vocab.content));
  const allergies = union(rules.allergies, llm.allergies);
  const avoidMoods = union(rules.avoidMoods, llm.avoid_moods);
  const servings = llm.servings && llm.servings >= 1 && llm.servings <= 20 ? Math.round(llm.servings) : null;
  return {
    ...rules,
    maxTotal: rules.maxTotal ?? (rules.minTotal === null && llm.max_total_rupees && llm.max_total_rupees > 0 ? Math.floor(llm.max_total_rupees) : null),
    servings: rules.servings ?? servings,
    moods: union(rules.moods, llm.moods).filter((m) => !avoidMoods.includes(m)),
    avoidMoods, excludeWords,
    keywords: union(rules.keywords, known(llm.food_words, vocab.search)).filter((w) => !excludeWords.includes(w)),
    wantProtein: rules.wantProtein || llm.wants_protein,
    diet: rules.diet !== 'any' ? rules.diet : llm.diet === 'unspecified' ? 'any' : llm.diet,
    noOnionGarlic: rules.noOnionGarlic || llm.no_onion_garlic,
    glutenFree: rules.glutenFree || allergies.includes('gluten'),
    allergies: allergies.filter((a) => a !== 'gluten'),
    action: rules.action ?? (llm.action === 'none' ? null : llm.action),
  };
}

const LIMIT_NAME: Record<BudgetSummary['limitedBy'], string> = { perOrder: 'per-order limit', daily: 'daily budget', weekly: 'weekly budget', monthly: 'monthly budget' };

export async function ask(
  deps: AssistantDeps,
  input: { message: string; context: AssistantContext | null; controls?: AssistantControls; student: Student; budget: BudgetSummary; now?: Date },
): Promise<AssistantReply> {
  const { dishes, llm, log = console.warn } = deps;
  const { message, context, controls = {}, student, budget } = input;
  const vocab = vocabulary(dishes);

  let signals = parseMessage(message, vocab);
  let engine: AssistantReply['engine'] = 'deterministic';
  if (llm) {
    try {
      signals = mergeLlm(signals, await llm.readMessage(message), vocab);
      engine = 'llm';
    } catch (e) {
      log(`LLM could not read the message; using rules only. ${(e as Error).message}`);
    }
  }
  if (controls.maxTotal) signals.maxTotal = controls.maxTotal;
  if (controls.minTotal) signals.minTotal = controls.minTotal;
  if (controls.moods?.length) signals.moods = controls.moods;
  if (controls.diet && controls.diet !== 'any') signals.diet = controls.diet;
  signals.noOnionGarlic ||= controls.noOnionGarlic ?? false;
  signals.glutenFree ||= controls.glutenFree ?? false;

  const intent = applyTurn(context?.intent ?? EMPTY_INTENT, signals);
  const shown = context?.shown ?? [];
  const notes: string[] = [];

  // The strictest of: what they said, and what their own settings leave them.
  let cap = budget.safeToSpend;
  if (intent.maxTotal !== null) {
    if (intent.maxTotal > cap) {
      notes.push(
        budget.limitedBy === 'perOrder'
          ? `You mentioned ${rupees(intent.maxTotal)}, but your per-order limit is ${rupees(cap)}, so I stayed within that.`
          : `You mentioned ${rupees(intent.maxTotal)}, but your ${LIMIT_NAME[budget.limitedBy]} has ${rupees(cap)} left, so I stayed within that.`,
      );
    }
    cap = Math.min(cap, intent.maxTotal);
  }

  const excludeIds = new Set<string>();
  if (signals.action === 'different') shown.forEach((s) => excludeIds.add(s.dishId));
  let ceiling = cap;
  if (signals.action === 'cheaper' && shown.length) {
    const average = shown.reduce((s, x) => s + x.total, 0) / shown.length;
    ceiling = Math.min(cap, Math.ceil(average) - 1);
    shown.forEach((s) => excludeIds.add(s.dishId));
  }

  const run = (c: number, exclude: Set<string>, i = intent) => recommend({ dishes, restaurantOf: deps.restaurantOf, student, intent: i, cap: c, excludeIds: exclude, now: input.now });
  let result = run(ceiling, excludeIds);
  let text = '';

  if (signals.action === 'cheaper' && shown.length && !result.picks.length) {
    // Already-shown dishes may still be the cheapest; say so instead of inventing something.
    result = run(ceiling, new Set());
    if (result.picks.length) text = 'I have no new dishes below that price. These are the cheapest of the ones you have seen.';
  } else if (signals.action === 'different' && !result.picks.length) {
    result = run(cap, new Set());
    if (result.picks.length) text = 'You have seen everything that fits, so here are the best matches again.';
  }

  text ||= describe(result, { intent, signals, ceiling, budget, usedProfileOnly: !hasSignals(signals) && !context && !controls.moods?.length });

  if (signals.missingFoods.length) notes.push(`The demo menus have no ${signals.missingFoods.join(' or ')}.`);
  if (result.blocked.length && (intent.keywords.length || !result.picks.length)) {
    const b = result.blocked[0]!;
    notes.push(`Left out ${b.name}${result.blocked.length > 1 ? ` and ${result.blocked.length - 1} more` : ''} to respect your dietary needs (${b.reason.toLowerCase()}).`);
  }
  if (signals.allergies.length || signals.glutenFree) {
    const list = [...signals.allergies, ...(signals.glutenFree ? (['gluten'] as const) : [])].map((a) => allergenLabel(a).toLowerCase());
    notes.push(`Avoiding ${list.join(' and ')} for this chat, including dishes that may contain traces or do not disclose allergens.`);
  }
  if (intent.servings > 1) notes.push(`Prices are for ${intent.servings} portions in one order.`);

  if (engine === 'llm' && llm) {
    try {
      const worded = await llm.wordReply({ message, draft: text, picks: result.picks });
      if (wordingIsFaithful(worded, text, result.picks)) text = worded;
      else log('LLM wording contained a number we did not calculate; using the template instead.');
    } catch (e) {
      log(`LLM could not word the reply; using the template. ${(e as Error).message}`);
    }
  }

  const merged = { ...student.needs, glutenFree: student.needs.glutenFree || intent.glutenFree, allergies: union(student.needs.allergies, intent.allergies) };
  const isNew = merged.glutenFree !== student.needs.glutenFree || merged.allergies.length !== student.needs.allergies.length;

  const keep = signals.action ? shown : [];
  return {
    text, notes, recommendations: result.picks, suggestions: suggest(intent, result, student, cap), budgetUsed: ceiling,
    unsavedNeeds: isNew ? merged : null, engine,
    context: {
      intent,
      shown: [...keep, ...result.picks.map((p) => ({ dishId: p.dish.id, total: p.bill.total }))].filter((s, i, a) => a.findIndex((x) => x.dishId === s.dishId) === i),
    },
  };
}

function wish(intent: AssistantIntent): string {
  const moods = intent.moods.map((m) => moodLabel(m).toLowerCase().replace('something ', ''));
  return [intent.diet !== 'any' ? dietLabel(intent.diet).toLowerCase() : '', ...moods, ...intent.keywords, intent.wantProtein ? 'higher-protein' : ''].filter(Boolean).join(', ');
}

function describe(r: RecommendResult, c: { intent: AssistantIntent; signals: TurnSignals; ceiling: number; budget: BudgetSummary; usedProfileOnly: boolean }): string {
  const { intent, ceiling } = c;
  const n = r.picks.length;
  const what = wish(intent);
  if (!n) {
    if (c.budget.safeToSpend <= 0) return `Your ${LIMIT_NAME[c.budget.limitedBy]} is used up, so I won't suggest an order right now. You can change your limits in My Budget.`;
    if (!r.cheapestSafe) return 'No dish on the demo menus meets all of your dietary needs, so I have nothing safe to suggest.';
    if (r.cheapestSafe.total > ceiling) return `Nothing that suits you comes in at ${rupees(ceiling)} once delivery and charges are added. The cheapest is ${r.cheapestSafe.name} at ${rupees(r.cheapestSafe.total)} all-in.`;
    return `I couldn't find a match within ${rupees(ceiling)}. Try a different craving or a wider budget.`;
  }
  const options = `${n} option${n > 1 ? 's' : ''}`;
  if (r.exactCount === 0 && what) {
    const seen = r.alreadySeen[0];
    if (seen) return `Of the ${what} dishes within ${rupees(ceiling)}, you have already seen the cheapest: ${seen.name} at ${rupees(seen.total)}. Here ${n > 1 ? 'are other options' : 'is another option'} in that budget.`;
    if (intent.minTotal) return `Nothing ${what} costs between ${rupees(intent.minTotal)} and ${rupees(ceiling)} all-in. Here ${n > 1 ? 'are the nearest alternatives' : 'is the nearest alternative'} in that range.`;
    const near = r.overBudget[0];
    return `Nothing ${what} fits ${rupees(ceiling)} all-in${near ? `; the closest is ${near.name} at ${rupees(near.total)}` : ''}. Here ${n > 1 ? 'are the nearest alternatives' : 'is the nearest alternative'} that ${n > 1 ? 'do' : 'does'}.`;
  }
  if (r.exactCount < n && what) return `${r.exactCount} ${r.alreadySeen.length ? 'new ' : ''}dish${r.exactCount > 1 ? 'es match' : ' matches'} exactly (${what}) within ${rupees(ceiling)}. I added ${n - r.exactCount} close alternative${n - r.exactCount > 1 ? 's' : ''}.`;
  if (c.usedProfileOnly) return `I didn't spot a budget, craving or dish in that, so ${n > 1 ? 'these picks use' : 'this pick uses'} your profile and stay${n > 1 ? '' : 's'} within ${rupees(ceiling)} all-in. Tell me what you feel like eating.`;
  if (c.signals.action === 'cheaper') return `Here ${n > 1 ? 'are' : 'is'} ${options} at ${rupees(ceiling)} or less, all-in.`;
  if (c.signals.action === 'different') return `Here ${n > 1 ? 'are' : 'is'} ${options} you haven't seen yet, within ${rupees(ceiling)} all-in.`;
  return `Here ${n > 1 ? 'are' : 'is'} ${options}${what ? ` for ${what}` : ''} within ${rupees(ceiling)}, with delivery and all charges included.`;
}

function suggest(intent: AssistantIntent, r: RecommendResult, student: Student, cap: number): string[] {
  const out: string[] = [];
  if (r.picks.length) out.push('Show me something cheaper', 'Something different');
  if (!intent.wantProtein) out.push('I want more protein');
  if (intent.diet === 'any' && student.needs.diet === 'any') out.push('Show vegan options');
  if (cap > 80) out.push('Suggest food under ₹80');
  if (!intent.moods.includes('sweet')) out.push('Something sweet');
  return out.slice(0, 5);
}
