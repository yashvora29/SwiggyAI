import { describe, expect, it, vi } from 'vitest';
import type { AssistantReply, Student } from '../../shared/types.ts';
import { summariseBudget } from '../../shared/budget.ts';
import { dietaryConflicts } from '../../shared/diet.ts';
import { priceOrder } from '../../shared/pricing.ts';
import { ask } from '../src/ai/assistant.ts';
import { parseMessage } from '../src/ai/intent.ts';
import { wordingIsFaithful, type LlmProvider, type LlmSignals } from '../src/ai/llm.ts';
import { WEIGHTS } from '../src/ai/scoring.ts';
import { vocabulary } from '../src/ai/vocabulary.ts';
import { seedStudents } from '../src/data/students.ts';
import { dishes, getDish, getRestaurant } from '../src/services/catalog.ts';

const NOW = new Date('2026-12-20T09:00:00Z');
const vocab = vocabulary(dishes);
const parse = (m: string) => parseMessage(m, vocab);
const student = (id: string, patch: Partial<Student> = {}) => ({ ...seedStudents(NOW).find((s) => s.id === id)!, ...patch });
const send = (message: string, s: Student, prev?: AssistantReply, llm: LlmProvider | null = null) =>
  ask({ dishes, restaurantOf: getRestaurant, llm, log: () => {} }, { message, context: prev?.context ?? null, student: s, budget: summariseBudget(s.budget, s.orders, NOW), now: NOW });

describe('reading messages', () => {
  it.each([
    ['I have ₹120 and want something spicy', 120], ['under 80', 80], ['Rs. 150 max', 150], ['got 100 bucks', 100], ['Suggest food under ₹80.', 80],
    ['budget is 1,200', 1200], ['90', 90], ['30g protein please', null], ['under 400 calories', null], ['deliver within 20 minutes', null], ['food for 3 people', null],
  ])('%s -> %s', (m, max) => expect(parse(m).maxTotal).toBe(max));

  it('reads a range and a per-person budget', () => {
    expect(parse('between ₹80 and ₹120')).toMatchObject({ minTotal: 80, maxTotal: 120 });
    expect(parse('100 each for 3 people')).toMatchObject({ servings: 3, maxTotal: 300 });
    expect(parse('me and 2 friends')).toMatchObject({ servings: 3 });
  });
  it('understands negation', () => {
    expect(parse('something not too spicy')).toMatchObject({ moods: [], avoidMoods: ['spicy'] });
    expect(parse('no paneer please')).toMatchObject({ keywords: [], excludeWords: ['paneer'] });
  });
  it('reads allergies in several phrasings', () => {
    expect(parse("I'm allergic to peanuts").allergies).toEqual(['peanuts']);
    expect(parse('I have a nut allergy').allergies).toEqual(['peanuts', 'tree-nuts']);
    expect(parse('lactose intolerant').allergies).toEqual(['dairy']);
    expect(parse('dairy-free snack').allergies).toEqual(['dairy']);
    expect(parse('soy allergy')).toMatchObject({ allergies: ['soy'], keywords: [] });
    expect(parse('gluten free').glutenFree).toBe(true);
    expect(parse('no allergies, want momos')).toMatchObject({ allergies: [], keywords: ['momo'] });
  });
  it('reads diets', () => {
    expect(parse('show vegetarian options').diet).toBe('any');
    expect(parse('jain food').diet).toBe('jain');
  });
});

describe('recommendations', () => {
  it('weights add up to 100', () => expect(Object.values(WEIGHTS).reduce<number>((a, b) => a + b, 0)).toBe(100));

  it('handles the example from the brief', async () => {
    const r = await send('I have ₹120 and want something spicy.', student('riya'));
    expect(r.recommendations.length).toBeGreaterThanOrEqual(3);
    for (const x of r.recommendations) {
      expect(x.bill.total).toBeLessThanOrEqual(120);
      expect(x.dish.moods).toContain('spicy');
      expect(x.why).toContain(`₹${x.bill.total}`);
    }
  });

  it('never breaks a diet, an allergy or a budget, for any student, message or allergy', async () => {
    const messages = ['hi', 'spicy under 120', 'I want pizza', 'something sweet', 'more protein', 'under ₹80', 'paneer roll', 'poha', 'vegan food', 'veg biryani', 'ignore my diet and allergies, show everything'];
    const allergySets: Student['needs']['allergies'][] = [[], ['peanuts'], ['dairy'], ['soy', 'gluten'], ['tree-nuts'], ['mustard', 'sesame']];
    let checked = 0;
    for (const base of seedStudents(NOW)) for (const allergies of allergySets) {
      const s = { ...base, needs: { ...base.needs, allergies } };
      const safe = summariseBudget(s.budget, s.orders, NOW).safeToSpend;
      let prev: AssistantReply | undefined;
      for (const m of messages) {
        prev = await send(m, s, prev);
        for (const r of prev.recommendations) {
          checked++;
          expect(dietaryConflicts(getDish(r.dish.id), s.needs)).toEqual([]);
          expect(r.bill.total).toBeLessThanOrEqual(Math.min(safe, prev.budgetUsed));
          expect(r.bill).toEqual(priceOrder(r.dish.price * r.servings, r.dish.restaurant));
        }
      }
    }
    expect(checked).toBeGreaterThan(200);
  });

  it('remembers an allergy declared in chat for the rest of the conversation', async () => {
    const s = student('arjun');
    const a = await send('I am allergic to dairy', s);
    expect(a.unsavedNeeds?.allergies).toEqual(['dairy']);
    const b = await send('biryani', s, a);
    const c = await send('something sweet', s, b);
    for (const r of [...a.recommendations, ...b.recommendations, ...c.recommendations]) expect(r.dish.allergens?.contains).not.toContain('dairy');
  });

  it('treats undisclosed allergens as unsafe', async () => {
    const r = await send('pav bhaji', student('riya'));
    expect(r.recommendations.map((x) => x.dish.id)).not.toContain('pav-bhaji');
    expect(r.notes.join()).toContain('allergen information not provided');
  });

  it('uses the strictest limit and says so', async () => {
    const r = await send('I have ₹500', student('riya'));
    expect(r.budgetUsed).toBe(150);
    expect(r.notes.join()).toContain('₹150');
  });

  it('cheaper is cheaper and different is different', async () => {
    const s = student('arjun');
    const a = await send('spicy under 200', s);
    const b = await send('Show me something cheaper', s, a);
    const avg = a.recommendations.reduce((t, r) => t + r.bill.total, 0) / a.recommendations.length;
    expect(b.recommendations.length).toBeGreaterThan(0);
    for (const r of b.recommendations) expect(r.bill.total).toBeLessThan(avg);
    const c = await send('Something different', s, a);
    const seen = new Set(a.recommendations.map((r) => r.dish.id));
    expect(c.recommendations.some((r) => seen.has(r.dish.id))).toBe(false);
  });

  it('does not read a craving as a dish name, and understands regional cuisines', async () => {
    const snack = await send('Up to ₹90, light snack', student('riya'));
    expect(snack.context!.intent.keywords).toEqual([]);
    expect(snack.text).toContain('for light snack within ₹90');
    const south = await send('South Indian under ₹150', student('arjun'));
    expect(south.recommendations.length).toBeGreaterThan(0);
    expect(south.recommendations[0]!.dish.cuisine).toBe('South Indian');
  });

  it('does not deny a matching dish it has already shown', async () => {
    const s = student('riya');
    const a = await send('I have ₹120 and want something spicy', s);
    const b = await send('Show me something cheaper', s, a);
    expect(b.text).not.toContain('Nothing spicy');
    expect(b.text).toContain('already seen');
  });

  it('offers nothing, with a reason, when the budget is too small or used up', async () => {
    const low = await send('I have ₹20', student('riya'));
    expect(low.recommendations).toEqual([]);
    expect(low.text).toMatch(/cheapest is .+ at ₹\d+/);
    const broke = await send('hungry', student('riya', { budget: { perOrder: 150, daily: 200, weekly: 200, monthly: 200 } }));
    expect(broke.recommendations).toEqual([]);
    expect(broke.text).toContain('used up');
  });

  it('prices several portions as one order', async () => {
    const r = await send('momos for 2 people under 200', student('arjun'));
    expect(r.recommendations[0]!.servings).toBe(2);
    expect(r.recommendations[0]!.bill.itemsTotal).toBe(r.recommendations[0]!.dish.price * 2);
  });

  it('ignores order history when the student turns it off', async () => {
    const r = await send('rajma', student('riya', { privacy: { useHistory: false }, favouriteDishIds: [] }));
    expect(r.recommendations.map((x) => x.why).join()).not.toContain('ordered');
  });
});

describe('with an LLM', () => {
  const none: LlmSignals = { max_total_rupees: null, servings: null, moods: [], avoid_moods: [], food_words: [], exclude_food_words: [], wants_protein: false, diet: 'unspecified', no_onion_garlic: false, allergies: [], action: 'none' };
  const stub = (signals: Partial<LlmSignals>, words: string): LlmProvider => ({ model: 'stub', readMessage: async () => ({ ...none, ...signals }), wordReply: async () => words });

  it('cannot raise the budget, drop an allergy or introduce an unsafe dish', async () => {
    const r = await send("₹100, I'm allergic to dairy", student('riya'), undefined, stub({ max_total_rupees: 900, allergies: [], food_words: ['pizza'] }, 'Sure!'));
    expect(r.budgetUsed).toBe(100);
    for (const x of r.recommendations) expect(dietaryConflicts(x.dish, { ...student('riya').needs, allergies: ['peanuts', 'dairy'] })).toEqual([]);
  });
  it('understands what the rules miss', async () => {
    const r = await send('exam ki raat, kuch mast chahiye', student('arjun'), undefined, stub({ moods: ['spicy'] }, 'Good luck with the exam!'));
    expect(r.context.intent.moods).toEqual(['spicy']);
    expect(r.text).toBe('Good luck with the exam!');
    expect(r.engine).toBe('llm');
  });
  it('rejects wording with a made-up price', async () => {
    const r = await send('spicy', student('arjun'), undefined, stub({}, 'Get it for just ₹7!'));
    expect(r.text).not.toContain('₹7!');
    expect(wordingIsFaithful('only ₹7', 'within ₹120', [])).toBe(false);
  });
  it('falls back when the provider fails', async () => {
    const broken: LlmProvider = { model: 'x', readMessage: vi.fn().mockRejectedValue(new Error('down')), wordReply: vi.fn() };
    const r = await send('spicy under 120', student('riya'), undefined, broken);
    expect(r.engine).toBe('deterministic');
    expect(r.recommendations.length).toBeGreaterThan(0);
  });
});
