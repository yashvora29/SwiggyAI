import { describe, expect, it } from 'vitest';
import { summariseBudget } from '../../shared/budget.ts';
import { priceOrder, splitBill } from '../../shared/pricing.ts';
import { istDay, weekStart } from '../../shared/time.ts';
import { offers } from '../src/data/offers.ts';
import { getRestaurant } from '../src/services/catalog.ts';

const tawa = getRestaurant('tawa-tales');
const offer = (code: string) => offers.find((o) => o.code === code)!;

describe('pricing', () => {
  it('adds every charge', () => {
    expect(priceOrder(89, tawa)).toEqual({ itemsTotal: 89, discount: 0, deliveryFee: 15, platformFee: 5, packagingFee: 3, gst: 4, total: 116 });
    expect(priceOrder(89, tawa, { packaging: 'eco' }).total).toBe(119);
    expect(priceOrder(0, tawa).total).toBe(0);
  });
  it('ignores eco packaging where it is not offered', () => expect(priceOrder(95, getRestaurant('hostel-handi'), { packaging: 'eco' }).packagingFee).toBe(5));
  it('applies offers only above their minimum and up to their cap', () => {
    expect(priceOrder(79, tawa, { offer: offer('HOSTEL15') }).discount).toBe(0);
    expect(priceOrder(80, tawa, { offer: offer('HOSTEL15') }).discount).toBe(12);
    expect(priceOrder(1000, tawa, { offer: offer('HOSTEL15') }).discount).toBe(30);
    expect(priceOrder(60, tawa, { offer: offer('FREERIDE') })).toMatchObject({ discount: 15, gst: 3, total: 71 });
  });
  it('splits to the exact rupee', () => {
    for (const totals of [[99, 65], [1, 1, 1], [99, 65, 0, 89, 30], [333, 10, 77]]) {
      const bill = priceOrder(totals.reduce((a, b) => a + b), tawa);
      const shares = splitBill(bill, totals);
      expect(shares.reduce((a, b) => a + b)).toBe(bill.total);
      totals.forEach((t, i) => { if (!t) expect(shares[i]).toBe(0); });
    }
  });
});

describe('budget', () => {
  const settings = { daily: 200, weekly: 900, monthly: 3000, perOrder: 150 };
  it('uses Indian calendar days and Monday weeks', () => {
    expect(istDay('2026-12-19T18:29:00Z')).toBe('2026-12-19');
    expect(istDay('2026-12-19T18:30:00Z')).toBe('2026-12-20');
    expect(weekStart('2026-12-20')).toBe('2026-12-14');
    expect(weekStart('2026-12-21')).toBe('2026-12-21');
  });
  it('reports the limit that binds', () => {
    const at = new Date('2026-12-20T09:00:00Z');
    expect(summariseBudget(settings, [], at)).toMatchObject({ safeToSpend: 150, limitedBy: 'perOrder' });
    const b = summariseBudget(settings, [{ placedAt: '2026-12-20T05:00:00Z', paid: 170 }], at);
    expect(b).toMatchObject({ safeToSpend: 30, limitedBy: 'daily' });
    expect(b.alerts[0]!.message).toContain('85% of your daily budget');
  });
});
