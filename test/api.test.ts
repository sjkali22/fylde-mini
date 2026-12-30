import { beforeEach, describe, expect, it } from "vitest";
import { app, WEBHOOK_SECRET } from "../src/app";
import { db, resetDb } from "../src/db";

beforeEach(() => resetDb());

const post = (path: string, body: unknown, headers: Record<string, string> = {}) =>
  app.request(path, {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify(body),
  });

describe("API", () => {
  it("lists products", async () => {
    const res = await app.request("/products");
    expect(res.status).toBe(200);
    const json = (await res.json()) as { data: unknown[] };
    expect(json.data.length).toBe(4);
  });

  it("refuses to place an order without a user", async () => {
    const res = await post("/orders", { lines: [{ productId: 1, quantity: 1 }] });
    expect(res.status).toBe(401);
  });

  it("places an order at the standard price for a first-time customer", async () => {
    const res = await post(
      "/orders",
      { lines: [{ productId: 1, quantity: 1 }] },
      { "x-user-id": "u_alice" },
    );
    expect(res.status).toBe(201);
    const json = (await res.json()) as { data: { total: string; status: string } };
    expect(json.data.status).toBe("pending");
    expect(json.data.total).toBe("153.99");
  });

  it("rejects an unknown product", async () => {
    const res = await post(
      "/orders",
      { lines: [{ productId: 999, quantity: 1 }] },
      { "x-user-id": "u_alice" },
    );
    expect(res.status).toBe(400);
  });
});

describe("order quantity", () => {
  it.each([0, -1, 1.5])("rejects a quantity of %s", async (quantity) => {
    const res = await post(
      "/orders",
      { lines: [{ productId: 1, quantity }] },
      { "x-user-id": "u_alice" },
    );
    expect(res.status).toBe(400);
    expect(db.orders).toEqual([]);
  });
});

/** Places an order as `userId` and returns its id. */
const placeOrder = async (userId: string, productId = 1): Promise<number> => {
  const res = await post(
    "/orders",
    { lines: [{ productId, quantity: 1 }] },
    { "x-user-id": userId },
  );
  const json = (await res.json()) as { data: { id: number } };
  return json.data.id;
};

describe("GET /orders/:id", () => {
  it("shows customers their own order", async () => {
    const id = await placeOrder("u_alice");
    const res = await app.request(`/orders/${id}`, { headers: { "x-user-id": "u_alice" } });
    expect(res.status).toBe(200);
  });

  it("returns the same 404 for someone else's order as for a missing one", async () => {
    const id = await placeOrder("u_alice");
    const asBob = { headers: { "x-user-id": "u_bob" } };
    const someoneElses = await app.request(`/orders/${id}`, asBob);
    const missing = await app.request("/orders/999", asBob);
    expect(someoneElses.status).toBe(404);
    expect(await someoneElses.json()).toEqual(await missing.json());
  });
});

/** Sends the payment provider's "paid" webhook for an order. */
const payOrder = (orderId: number, paymentId = `pay_${orderId}`) =>
  post(
    "/webhooks/payment",
    { orderId, paymentId, status: "paid" },
    { "x-webhook-secret": WEBHOOK_SECRET },
  );

const creditOf = (userId: string) => db.users.find((u) => u.id === userId)?.credit;

// Bob was referred by Alice.
describe("referral credit", () => {
  it("gives the referrer 5 pounds when the friend's first order is paid", async () => {
    await payOrder(await placeOrder("u_bob"));
    expect(creditOf("u_alice")).toBe("5.00");
  });

  it("is not paid again when the webhook is repeated", async () => {
    const id = await placeOrder("u_bob");
    await payOrder(id);
    const repeat = await payOrder(id);
    expect(repeat.status).toBe(200); // anything else would make the provider keep retrying
    expect(creditOf("u_alice")).toBe("5.00");
  });

  it("is not paid for the friend's later orders", async () => {
    await payOrder(await placeOrder("u_bob"));
    await payOrder(await placeOrder("u_bob"));
    expect(creditOf("u_alice")).toBe("5.00");
  });

  it("is still paid if an earlier order was never paid for", async () => {
    await placeOrder("u_bob"); // abandoned
    await payOrder(await placeOrder("u_bob"));
    expect(creditOf("u_alice")).toBe("5.00");
  });
});

describe("late payment webhooks", () => {
  it.each(["dispatched", "cancelled"] as const)("leave a %s order as it is", async (status) => {
    const id = await placeOrder("u_alice");
    await payOrder(id);
    const order = db.orders.find((o) => o.id === id)!;
    order.status = status;

    const res = await payOrder(id);
    expect(res.status).toBe(200);
    expect(order.status).toBe(status);
  });
});
