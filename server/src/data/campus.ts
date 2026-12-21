import type { CampusEvent, GroupOrder } from '../../../shared/types.ts';
import { NO_NEEDS } from '../../../shared/diet.ts';
import { addDays, istDay } from '../../../shared/time.ts';

/** SAMPLE DATA: fictional events and group orders, dated relative to the day the data is created. */
export function seedEvents(now = new Date()): CampusEvent[] {
  const d = (n: number) => addDays(istDay(now), n);
  const base = {
    createdBy: 'seed', organiserRole: 'representative' as const, college: 'Demo Institute of Technology',
    contact: { name: 'Demo Organiser', email: 'organiser@example.com', phone: '9000000000' },
  };
  return [
    { ...base, id: 'ev-codesprint', name: 'CodeSprint Overnight Hackathon', category: 'Technical festival', date: d(4), attendees: 120, budgetPerPerson: 110, cuisines: ['Indo-Chinese', 'Street Food'], requirements: 'Late-night snacks and one full meal. Half vegetarian.' },
    { ...base, id: 'ev-film', name: 'Film Club Screening', category: 'Club meeting', date: d(9), attendees: 30, budgetPerPerson: 60, cuisines: ['Cafe', 'Street Food'], requirements: 'Finger food only.' },
    { ...base, id: 'ev-aarohan', name: 'Aarohan Cultural Fest', category: 'College fest', date: d(18), attendees: 600, budgetPerPerson: 130, cuisines: ['North Indian', 'South Indian', 'Desserts'], requirements: 'Separate Jain counter. Ingredient cards on every stall.' },
    { ...base, id: 'ev-econ', name: 'Economics Department Lunch', category: 'Department gathering', date: d(26), attendees: 55, budgetPerPerson: 140, cuisines: ['North Indian'], requirements: 'Thalis, served by 1 pm.' },
  ];
}

export function seedGroups(now = new Date()): GroupOrder[] {
  return [{
    id: 'ROOM21', title: 'Room 21 movie night', hostId: 'arjun', restaurantId: 'tawa-tales', eventId: null, perPersonCap: 130, status: 'open', createdAt: now.toISOString(),
    participants: [
      { id: 'p1', studentId: 'arjun', name: 'Arjun Nair', needs: NO_NEEDS, lines: [{ dishId: 'paneer-kathi-roll', qty: 1 }] },
      { id: 'p2', studentId: null, name: 'Kabir (demo friend)', needs: NO_NEEDS, lines: [{ dishId: 'pav-bhaji', qty: 1 }] },
    ],
  }];
}
