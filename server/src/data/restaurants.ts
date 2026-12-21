import type { Restaurant } from '../../../shared/types.ts';

/** SAMPLE DATA. These restaurants are fictional; ratings, fees and times are simulated. */
export const restaurants: Restaurant[] = [
  { id: 'idli-junction', name: 'Idli Junction', area: 'North Gate', cuisines: ['South Indian'], rating: 4.4, etaMin: 22, deliveryFee: 12, packaging: { standardFee: 0, eco: { fee: 5, material: 'Areca leaf plate in a paper bag' } } },
  { id: 'tawa-tales', name: 'Tawa Tales', area: 'Hostel Road', cuisines: ['Street Food', 'North Indian'], rating: 4.3, etaMin: 25, deliveryFee: 15, packaging: { standardFee: 3, eco: { fee: 6, material: 'Uncoated paper wrap' } } },
  { id: 'hostel-handi', name: 'Hostel Handi', area: 'Hostel Road', cuisines: ['Biryani', 'North Indian'], rating: 4.2, etaMin: 32, deliveryFee: 18, packaging: { standardFee: 5, eco: null } },
  { id: 'punjabi-corner', name: 'Punjabi Rasoi Corner', area: 'Library Lane', cuisines: ['North Indian'], rating: 4.5, etaMin: 30, deliveryFee: 15, packaging: { standardFee: 4, eco: { fee: 9, material: 'Sugarcane bagasse tray' } } },
  { id: 'momo-mohalla', name: 'Momo Mohalla', area: 'Metro Market', cuisines: ['Tibetan', 'Street Food'], rating: 4.1, etaMin: 24, deliveryFee: 12, packaging: { standardFee: 2, eco: null } },
  { id: 'canteen-wok', name: 'Canteen Wok', area: 'Metro Market', cuisines: ['Indo-Chinese'], rating: 4.0, etaMin: 28, deliveryFee: 15, packaging: { standardFee: 4, eco: { fee: 8, material: 'Kraft paper box' } } },
  { id: 'green-tiffin', name: 'Green Tiffin', area: 'Sports Complex', cuisines: ['Healthy', 'North Indian'], rating: 4.6, etaMin: 26, deliveryFee: 15, packaging: { standardFee: 3, eco: { fee: 7, material: 'Sugarcane bagasse bowl' } } },
  { id: 'sandwich-adda', name: 'Sandwich Adda', area: 'North Gate', cuisines: ['Cafe', 'Street Food'], rating: 4.2, etaMin: 18, deliveryFee: 10, packaging: { standardFee: 2, eco: { fee: 4, material: 'Uncoated paper wrap' } } },
  { id: 'satvik-rasoi', name: 'Satvik Rasoi', area: 'Library Lane', cuisines: ['Gujarati', 'North Indian'], rating: 4.5, etaMin: 34, deliveryFee: 15, packaging: { standardFee: 4, eco: { fee: 8, material: 'Sugarcane bagasse tray' } } },
  { id: 'mithai-mornings', name: 'Mithai Mornings', area: 'Temple Street', cuisines: ['Desserts'], rating: 4.4, etaMin: 20, deliveryFee: 12, packaging: { standardFee: 2, eco: null } },
];
