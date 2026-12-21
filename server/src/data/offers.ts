import type { EventOffer, Offer } from '../../../shared/types.ts';

/** SIMULATED offers. None of these are real Swiggy promotions. */
export const offers: Offer[] = [
  { code: 'FIRSTBITE', title: '₹30 off your first order', description: 'For students with no previous orders. Food worth ₹60 or more.', minItems: 60, type: 'flat', value: 30, maxDiscount: 30, firstOrderOnly: true },
  { code: 'HOSTEL15', title: '15% off, up to ₹30', description: 'On food worth ₹80 or more.', minItems: 80, type: 'percent', value: 15, maxDiscount: 30 },
  { code: 'FREERIDE', title: 'Free delivery', description: 'On food worth ₹60 or more.', minItems: 60, type: 'delivery', value: 0, maxDiscount: 20 },
  { code: 'POINTS25', title: '₹25 off with points', description: 'One use. Food worth ₹50 or more.', minItems: 50, type: 'flat', value: 25, maxDiscount: 25, pointsCost: 150 },
  { code: 'POINTS60', title: '₹60 off with points', description: 'One use. Food worth ₹120 or more.', minItems: 120, type: 'flat', value: 60, maxDiscount: 60, pointsCost: 350 },
];

/** Applied automatically once enough people have picked food. */
export const GROUP_OFFER: Offer & { minPeople: number } = {
  code: 'GROUP10', title: '10% off group orders', description: 'For 4 or more people, up to ₹150.', minPeople: 4, minItems: 1, type: 'percent', value: 10, maxDiscount: 150,
};

export const eventOffers: EventOffer[] = [
  { id: 'club-combo', kind: 'Custom menu', title: 'Club meeting snack box', detail: 'Samosa, sandwich and cold coffee at one fixed price per person.', minAttendees: 10 },
  { id: 'slot', kind: 'Scheduled delivery', title: 'Pick a delivery slot', detail: 'Food arrives in a chosen 30-minute window, split across two drop points.', minAttendees: 25 },
  { id: 'bulk-12', kind: 'Bulk order', title: '12% off bulk thalis', detail: 'On 50 or more thalis from one kitchen, ordered a day ahead.', minAttendees: 50 },
  { id: 'fest-stall', kind: 'Partner restaurant', title: 'Fest stall partners', detail: 'Two partner kitchens serve on campus for the day.', minAttendees: 200 },
  { id: 'fest-18', kind: 'Event discount', title: '18% off for large fests', detail: 'Across all partner kitchens for events of 300 or more.', minAttendees: 300 },
];
