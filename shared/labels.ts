import type { Allergen, Diet, EventCategory, Mood } from './types.ts';

export const MOODS: { id: Mood; label: string }[] = [
  { id: 'comfort', label: 'Comfort food' },
  { id: 'spicy', label: 'Spicy' },
  { id: 'sweet', label: 'Something sweet' },
  { id: 'healthy', label: 'Healthy' },
  { id: 'filling', label: 'Filling' },
  { id: 'light', label: 'Light snack' },
  { id: 'street', label: 'Street food' },
  { id: 'traditional', label: 'Traditional Indian' },
];

export const DIETS: { id: Diet; label: string }[] = [
  { id: 'any', label: 'Vegetarian' },
  { id: 'vegan', label: 'Vegan' },
  { id: 'jain', label: 'Jain' },
];

export const ALLERGENS: { id: Allergen; label: string }[] = [
  { id: 'dairy', label: 'Dairy' },
  { id: 'gluten', label: 'Gluten' },
  { id: 'peanuts', label: 'Peanuts' },
  { id: 'tree-nuts', label: 'Tree nuts' },
  { id: 'soy', label: 'Soy' },
  { id: 'sesame', label: 'Sesame' },
  { id: 'mustard', label: 'Mustard' },
];

export const CUISINES = ['South Indian', 'North Indian', 'Street Food', 'Biryani', 'Indo-Chinese', 'Tibetan', 'Healthy', 'Cafe', 'Gujarati', 'Desserts'];

export const EVENT_CATEGORIES: EventCategory[] = [
  'College fest', 'Cultural event', 'Technical festival', 'Club meeting', 'Farewell party', "Freshers' party", 'Department gathering', 'Seminar',
];

export const allergenLabel = (id: Allergen) => ALLERGENS.find((a) => a.id === id)?.label ?? id;
export const moodLabel = (id: Mood) => MOODS.find((m) => m.id === id)?.label ?? id;
export const dietLabel = (id: Diet) => DIETS.find((d) => d.id === id)?.label ?? id;
export const rupees = (n: number) => `₹${n.toLocaleString('en-IN')}`;
