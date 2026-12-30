import type { Money, Order, OrderLine, Product } from "../types";

/** A single pen keeps the lower price if it's reordered within this many days. */
export const PRICE_LOCK_DAYS = 25;
const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * When the customer's most recent single-pen order was dispatched, or null if
 * they have never had one dispatched.
 */
export function lastSinglePenDispatch(
  orders: Order[],
  products: Product[],
): Date | null {
  const singlePenIds = new Set(
    products.filter((p) => p.singlePen).map((p) => p.id),
  );
  // Check every order: the first match is usually the oldest, not the latest.
  let latest: Date | null = null;
  for (const order of orders) {
    const hasSinglePen = order.lines.some((l) => singlePenIds.has(l.productId));
    if (!hasSinglePen || !order.dispatchedAt) continue;
    if (!latest || order.dispatchedAt > latest) latest = order.dispatchedAt;
  }
  return latest;
}

/**
 * Price-lock rule: the lock lasts exactly 25 days (25 x 24 hours) from the
 * moment the last single pen was dispatched. Ordering at any point before
 * that moment gets the lock price; at or after it, the standard price.
 */
export function isPriceLockActive(
  lastDispatch: Date | null,
  now: Date,
): boolean {
  if (!lastDispatch) return false;
  // Compare exact times. Rounding down to whole days kept the lock on until day 26.
  const elapsedMs = now.getTime() - lastDispatch.getTime();
  return elapsedMs < PRICE_LOCK_DAYS * DAY_MS;
}

/** The price a customer pays for one unit of `product` right now. */
export function unitPriceFor(product: Product, lockActive: boolean): Money {
  if (product.singlePen && lockActive && product.lockPrice) {
    return product.lockPrice;
  }
  return product.standardPrice;
}

export type Totals = {
  subtotal: Money;
  vat: Money;
  delivery: Money;
  total: Money;
};

/** "4.99" -> 499. Rounded because 1.15 * 100 is 114.99999999999999 in JavaScript. */
const toPence = (money: Money): number => Math.round(Number(money) * 100);

/** 499 -> "4.99" */
const toMoney = (pence: number): Money => (pence / 100).toFixed(2);

/**
 * Order totals. All prices INCLUDE VAT (UK retail), so `vat` is the VAT
 * contained in the subtotal, for the invoice - it is not added on top.
 * total = subtotal + delivery. Every value is a string with 2 decimals.
 */
export function computeTotals(
  lines: OrderLine[],
  products: Product[],
  delivery: Money,
): Totals {
  // Work in whole pence, because pounds as decimals can be a penny out.
  let subtotal = 0;
  let vat = 0;
  for (const line of lines) {
    const product = products.find((p) => p.id === line.productId);
    if (!product) throw new Error(`Unknown product ${line.productId}`);
    const lineTotal = toPence(line.unitPrice) * line.quantity;
    subtotal += lineTotal;
    // The price already includes VAT: 120p at 20% is 100p + 20p, so VAT is 20/120.
    vat += (lineTotal * product.vatRate) / (100 + product.vatRate);
  }
  return {
    subtotal: toMoney(subtotal),
    // Round once, at the end, so rounding doesn't build up line by line.
    vat: toMoney(Math.round(vat)),
    delivery,
    total: toMoney(subtotal + toPence(delivery)),
  };
}
