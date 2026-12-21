/** Types shared by the API and the web app. All money is whole rupees. */

/** Every CampusBite dish is vegetarian, so 'any' means vegetarian with no further restriction. */
export type Diet = 'any' | 'vegan' | 'jain';
export type Allergen =
  | 'dairy' | 'gluten' | 'peanuts' | 'tree-nuts' | 'soy' | 'sesame' | 'mustard';
export type Mood = 'comfort' | 'spicy' | 'sweet' | 'healthy' | 'filling' | 'light' | 'street' | 'traditional';
export type PackagingChoice = 'standard' | 'eco';

export interface DietaryNeeds {
  diet: Diet;
  noOnionGarlic: boolean;
  glutenFree: boolean;
  allergies: Allergen[];
}

export interface Nutrition {
  calories: number; protein: number; carbs: number; fat: number; fibre: number; sugar: number; sodium: number;
}

export interface Restaurant {
  id: string;
  name: string;
  area: string;
  cuisines: string[];
  rating: number;
  etaMin: number;
  deliveryFee: number;
  packaging: { standardFee: number; eco: { fee: number; material: string } | null };
}

export interface Dish {
  id: string;
  restaurantId: string;
  name: string;
  description: string;
  image: string;
  price: number;
  cuisine: string;
  moods: Mood[];
  /** Extra words people search with. */
  keywords: string[];
  /** CampusBite is vegetarian only. */
  kind: 'veg';
  vegan: boolean;
  /** True only when the (sample) restaurant record says it is verified. */
  jainVerified: boolean;
  onionGarlic: boolean;
  spiceLevel: 0 | 1 | 2 | 3;
  popular: boolean;
  ingredients: { main: string[]; secondary: string[]; oil: string | null; sauces: string[] };
  /** null = the restaurant has not disclosed allergens. Treated as unsafe for anyone with an allergy. */
  allergens: { contains: Allergen[]; mayContain: Allergen[] } | null;
  /** null = not provided. Never estimated. */
  nutrition: Nutrition | null;
  updatedAt: string;
}

export interface DishWithRestaurant extends Dish {
  restaurant: Restaurant;
  /** All-in cost of one portion ordered alone with standard packaging. */
  estimate: PriceBreakdown;
  /** Reasons this dish conflicts with the current student's declared needs. Empty = compatible. */
  conflicts: string[];
}

export interface PriceBreakdown {
  itemsTotal: number; discount: number; deliveryFee: number; platformFee: number; packagingFee: number; gst: number; total: number;
}

export interface BudgetSettings { daily: number; weekly: number; monthly: number; perOrder: number }

export interface BudgetWindow { limit: number; spent: number; remaining: number; percent: number }

export interface BudgetSummary {
  settings: BudgetSettings;
  today: BudgetWindow;
  week: BudgetWindow;
  month: BudgetWindow;
  /** Most one order can cost without breaking any limit. */
  safeToSpend: number;
  limitedBy: 'perOrder' | 'daily' | 'weekly' | 'monthly';
  averageMeal: number;
  orderCount: number;
  last14Days: { date: string; spent: number }[];
  alerts: { level: 'warning' | 'over'; message: string }[];
}

export interface OrderLine { dishId: string; name: string; qty: number; price: number }

export interface Order {
  id: string;
  placedAt: string;
  restaurantId: string;
  restaurantName: string;
  lines: OrderLine[];
  bill: PriceBreakdown;
  /** What this student paid. For group orders, only their share. */
  paid: number;
  packaging: PackagingChoice;
  coupon: string | null;
  pointsEarned: number;
  kind: 'solo' | 'group';
  simulated: true;
}

export interface PointsEntry { id: string; at: string; label: string; points: number }

export interface Student {
  id: string;
  name: string;
  college: string;
  course: string;
  needs: DietaryNeeds;
  favouriteCuisines: string[];
  favouriteDishIds: string[];
  moods: Mood[];
  budget: BudgetSettings;
  privacy: { useHistory: boolean };
  orders: Order[];
  points: PointsEntry[];
  redeemedCoupons: string[];
  cart: CartState;
  readNotifications: string[];
}

export interface CartState {
  lines: { dishId: string; qty: number }[];
  coupon: string | null;
  packaging: PackagingChoice;
}

export interface CartView {
  restaurant: Restaurant | null;
  lines: { dish: Dish; qty: number; lineTotal: number; conflicts: string[] }[];
  itemCount: number;
  coupon: { code: string; applied: boolean; message: string } | null;
  packaging: PackagingChoice;
  bill: PriceBreakdown;
  budget: { within: boolean; overBy: number; safeToSpend: number; limitedBy: BudgetSummary['limitedBy'] };
}

export interface Offer {
  code: string;
  title: string;
  description: string;
  minItems: number;
  type: 'flat' | 'percent' | 'delivery';
  value: number;
  maxDiscount: number;
  firstOrderOnly?: boolean;
  /** Points needed to unlock. Absent = available to everyone. */
  pointsCost?: number;
}

export interface OfferView extends Offer { status: 'available' | 'locked' | 'used'; reason: string | null }

export interface RewardsView {
  balance: number;
  ledger: PointsEntry[];
  offers: OfferView[];
  milestones: { id: string; title: string; detail: string; points: number; progress: number; target: number }[];
}

export interface Notification { id: string; title: string; body: string; link: string; read: boolean }

export interface Me {
  student: Omit<Student, 'cart' | 'readNotifications' | 'redeemedCoupons'>;
  budget: BudgetSummary;
  cart: CartView;
  rewards: RewardsView;
  notifications: Notification[];
}

export type EventCategory =
  | 'College fest' | 'Cultural event' | 'Technical festival' | 'Club meeting' | 'Farewell party' | "Freshers' party" | 'Department gathering' | 'Seminar';

export interface CampusEvent {
  id: string;
  createdBy: string;
  organiserRole: 'student' | 'representative';
  college: string;
  name: string;
  category: EventCategory;
  /** YYYY-MM-DD */
  date: string;
  attendees: number;
  budgetPerPerson: number;
  cuisines: string[];
  requirements: string;
  /** Only returned to the person who registered the event. */
  contact: { name: string; email: string; phone: string } | null;
}

export interface EventOffer {
  id: string; title: string; detail: string; minAttendees: number;
  kind: 'Event discount' | 'Bulk order' | 'Partner restaurant' | 'Scheduled delivery' | 'Custom menu';
}

export interface GroupParticipant {
  id: string;
  /** Set when the participant is a demo student who joined themselves. */
  studentId: string | null;
  name: string;
  needs: DietaryNeeds;
  lines: { dishId: string; qty: number }[];
}

export interface GroupOrder {
  id: string;
  title: string;
  hostId: string;
  restaurantId: string;
  eventId: string | null;
  perPersonCap: number;
  participants: GroupParticipant[];
  status: 'open' | 'placed';
  createdAt: string;
}

export interface GroupOrderView extends Omit<GroupOrder, 'participants'> {
  restaurant: Restaurant;
  hostName: string;
  isHost: boolean;
  myParticipantId: string | null;
  participants: (Omit<GroupParticipant, 'needs'> & { items: OrderLine[]; itemsTotal: number; share: number; overCap: boolean; canEdit: boolean; diet: Diet })[];
  bill: PriceBreakdown;
  discountNote: string;
  perPersonAverage: number;
  readyCount: number;
}

/* ---------- Assistant ---------- */

export interface AssistantIntent {
  maxTotal: number | null;
  minTotal: number | null;
  servings: number;
  moods: Mood[];
  avoidMoods: Mood[];
  keywords: string[];
  excludeWords: string[];
  wantProtein: boolean;
  diet: Diet;
  noOnionGarlic: boolean;
  glutenFree: boolean;
  allergies: Allergen[];
}

export interface AssistantContext { intent: AssistantIntent; shown: { dishId: string; total: number }[] }

export interface ScorePart { key: 'budget' | 'preference' | 'mood' | 'rating' | 'delivery' | 'variety'; label: string; weight: number; score: number }

export interface Recommendation {
  dish: DishWithRestaurant;
  servings: number;
  bill: PriceBreakdown;
  score: number;
  parts: ScorePart[];
  why: string;
}

export interface AssistantReply {
  text: string;
  notes: string[];
  recommendations: Recommendation[];
  suggestions: string[];
  budgetUsed: number;
  /** Declared in chat but not saved to the profile yet. */
  unsavedNeeds: DietaryNeeds | null;
  context: AssistantContext;
  engine: 'deterministic' | 'llm';
}

export interface IntegrationStatus {
  llm: { configured: boolean; model: string | null };
  swiggyMcp: { configured: boolean; connected: boolean; tools: string[]; message: string };
  storage: 'file' | 'mongodb';
}

export interface LiveRestaurant {
  id: string | null; name: string; cuisines: string[]; rating: number | null; etaMinutes: number | null; status: string | null;
  /** Swiggy's own wording, e.g. "15K+" and "₹400 for two". */
  ratingCount: string | null; etaRange: string | null; costForTwo: string | null; area: string | null; distanceKm: number | null;
  /** Only https URLs on Swiggy's image host are passed through. */
  imageUrl: string | null; offer: string | null; freeDelivery: boolean;
  /** Swiggy marks paid placements by ending the name in "(Ad)". The marker is moved here and removed from `name`. */
  sponsored: boolean;
}
export interface LiveSearchPage { restaurants: LiveRestaurant[]; total: number | null; nextOffset: number | null }
