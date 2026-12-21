import type { DietaryNeeds, Dish } from './types.ts';
import { allergenLabel } from './labels.ts';

export const NO_NEEDS: DietaryNeeds = { diet: 'any', noOnionGarlic: false, glutenFree: false, allergies: [] };

/**
 * Mandatory eligibility check. Returns every reason a dish conflicts with someone's needs.
 * Missing information counts as a conflict: an undisclosed allergen list is never "safe".
 */
export function dietaryConflicts(dish: Dish, needs: DietaryNeeds): string[] {
  const out: string[] = [];
  const { diet } = needs;
  if (diet !== 'any') {
    if (diet === 'vegan' && dish.kind === 'veg' && !dish.vegan) out.push('Not vegan');
    if (diet === 'jain' && dish.kind === 'veg' && !dish.jainVerified) out.push('Not verified as Jain-friendly');
  }
  if (needs.noOnionGarlic && dish.onionGarlic) out.push('Contains onion or garlic');

  const avoid = new Set(needs.allergies);
  if (needs.glutenFree) avoid.add('gluten');
  if (avoid.size) {
    if (!dish.allergens) out.push('Allergen information not provided');
    else {
      for (const a of avoid) {
        if (dish.allergens.contains.includes(a)) out.push(`Contains ${allergenLabel(a).toLowerCase()}`);
        else if (dish.allergens.mayContain.includes(a)) out.push(`May contain ${allergenLabel(a).toLowerCase()}`);
      }
    }
  }
  return out;
}

/**
 * Check a dish against several sets of needs at once (saved profile, plus anything said in chat).
 * Every set must pass, so something said in chat can tighten a profile but never loosen it.
 */
export function conflictsForAll(dish: Dish, ...needs: DietaryNeeds[]): string[] {
  return [...new Set(needs.flatMap((n) => dietaryConflicts(dish, n)))];
}
