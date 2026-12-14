import { describe, expect, it } from "vitest";
import type { OwnerId } from "@/shared/kernel/owner";
import { authorizedCron, handleNotification, orderIdOf, readOAuthCookie } from "./meli-routes";

const OWNER = "11111111-1111-4111-8111-111111111111" as OwnerId;
const notification = { _id: "x", topic: "orders_v2", resource: "/orders/2000003508419013", user_id: 123456, attempts: 1 };

describe("webhook", () => {
  it("applies an order notification for the connected seller (spec: Notification for a sale)", async () => {
    const applied: [string, string][] = [];
    const result = await handleNotification(notification, {
      ownerOfSeller: async (seller) => (seller === "123456" ? OWNER : null),
      applyOrder: async (owner, orderId) => void applied.push([owner, orderId]),
    });
    expect(result).toBe("applied");
    expect(applied).toEqual([[OWNER, "2000003508419013"]]);
  });

  it("changes nothing for another seller or another topic (spec: Notification for another seller)", async () => {
    const deps = { ownerOfSeller: async () => null, applyOrder: async () => expect.unreachable() };
    expect(await handleNotification(notification, deps)).toBe("ignored");
    expect(orderIdOf({ ...notification, topic: "items" })).toBeNull();
    expect(orderIdOf({ ...notification, resource: "/orders/abc" })).toBeNull();
    expect(orderIdOf("garbage")).toBeNull();
  });
});

describe("cron secret", () => {
  it("accepts only the right bearer secret", () => {
    const secret = "0123456789abcdef-secret";
    expect(authorizedCron(`Bearer ${secret}`, secret)).toBe(true);
    expect(authorizedCron("Bearer wrong", secret)).toBe(false);
    expect(authorizedCron(null, secret)).toBe(false);
    expect(authorizedCron(`Bearer ${secret}`, undefined)).toBe(false);
  });
});

describe("OAuth cookie", () => {
  it("reads only a well-formed cookie", () => {
    expect(readOAuthCookie(JSON.stringify({ state: "s", codeVerifier: "v", ownerId: "o" }))).toEqual({ state: "s", codeVerifier: "v", ownerId: "o" });
    expect(readOAuthCookie("{bad")).toBeNull();
    expect(readOAuthCookie(JSON.stringify({ state: "s" }))).toBeNull();
    expect(readOAuthCookie(undefined)).toBeNull();
  });
});
