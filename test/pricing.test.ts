import { describe, expect, it } from "vitest";
import { db, resetDb } from "../src/db";
import { computeTotals, isPriceLockActive } from "../src/lib/pricing";

const DAY = 24 * 60 * 60 * 1000;
const now = new Date("2027-01-20T10:00:00Z");

describe("isPriceLockActive", () => {
  it("is off when there was no previous single pen", () => {
    expect(isPriceLockActive(null, now)).toBe(false);
  });
  it("is on 24 days after dispatch", () => {
    expect(isPriceLockActive(new Date(now.getTime() - 24 * DAY), now)).toBe(true);
  });
  it("is off 25 days and 1 hour after dispatch", () => {
    const dispatched = new Date(now.getTime() - 25 * DAY - 60 * 60 * 1000);
    expect(isPriceLockActive(dispatched, now)).toBe(false);
  });
  it("is still on 1 millisecond before 25 days", () => {
    const dispatched = new Date(now.getTime() - 25 * DAY + 1);
    expect(isPriceLockActive(dispatched, now)).toBe(true);
  });
  it("is off at exactly 25 days", () => {
    const dispatched = new Date(now.getTime() - 25 * DAY);
    expect(isPriceLockActive(dispatched, now)).toBe(false);
  });
});

describe("computeTotals", () => {
  resetDb();

  it("adds delivery to a zero-VAT order", () => {
    const t = computeTotals(
      [{ productId: 1, quantity: 1, unitPrice: "109.00" }],
      db.products,
      "4.99",
    );
    expect(t).toEqual({
      subtotal: "109.00",
      vat: "0.00",
      delivery: "4.99",
      total: "113.99",
    });
  });

  it("works out the VAT included in a 20% item", () => {
    const t = computeTotals(
      [{ productId: 3, quantity: 1, unitPrice: "12.00" }],
      db.products,
      "4.99",
    );
    expect(t.vat).toBe("2.00");
    expect(t.total).toBe("16.99");
  });

  it("adds delivery once, however many items are ordered", () => {
    const t = computeTotals(
      [
        { productId: 1, quantity: 2, unitPrice: "149.00" },
        { productId: 2, quantity: 1, unitPrice: "199.00" },
      ],
      db.products,
      "4.99",
    );
    expect(t.subtotal).toBe("497.00");
    expect(t.total).toBe("501.99");
  });

  it("only counts VAT on the 20% items in a mixed order", () => {
    const t = computeTotals(
      [
        { productId: 1, quantity: 1, unitPrice: "149.00" }, // 0%
        { productId: 3, quantity: 2, unitPrice: "12.00" }, // 20%, 4.00 VAT inside
      ],
      db.products,
      "4.99",
    );
    expect(t).toEqual({
      subtotal: "173.00",
      vat: "4.00",
      delivery: "4.99",
      total: "177.99",
    });
  });

  it("rounds half a penny of VAT up", () => {
    // 807p * 20 / 120 = 134.5p. In decimal pounds this comes out as 1.34.
    const t = computeTotals(
      [{ productId: 3, quantity: 1, unitPrice: "8.07" }],
      db.products,
      "4.99",
    );
    expect(t.vat).toBe("1.35");
  });
});
