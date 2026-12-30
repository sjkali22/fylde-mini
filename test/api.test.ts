import { beforeEach, describe, expect, it } from "vitest";
import { app } from "../src/app";
import { resetDb } from "../src/db";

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
