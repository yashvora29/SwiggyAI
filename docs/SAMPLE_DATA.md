# Sample data

Everything in `server/src/data` is invented for the demo.

| File | Contents |
| --- | --- |
| `restaurants.ts` | 10 fictional restaurants with fees, ratings and packaging options |
| `dishes.ts` | 28 vegetarian dishes with ingredients, allergens and nutrition |
| `students.ts` | 3 students with preferences, budgets and past orders |
| `campus.ts` | 4 campus events and 1 open group order (`ROOM21`) |
| `offers.ts` | Coupons, the group discount and event offers |

## Rules

- **Every dish is vegetarian.**
- **Nothing here came from a restaurant.** The app labels it as sample data wherever it appears.
- **`null` means not disclosed.** Pav Bhaji and Veg Thukpa have no allergen data, and several dishes have no nutrition data. The app says so and never estimates.
- **Dates are relative.** Orders and events are placed around the day the data is first created.
- **Budgets follow Indian calendar days.** Weeks start on Monday and months on the 1st, so a fresh demo early in a month shows little monthly spending.

## Charges

| Charge | Amount |
| --- | --- |
| Delivery | ₹10 to ₹18, by restaurant |
| Platform fee | ₹5 |
| Packaging | ₹0 to ₹5 standard, ₹4 to ₹9 for the alternative where offered |
| GST | 5% of food after discount, rounded to a rupee |

After changing sample data, delete `server/.data` and restart. Menus and offers reload without that.
