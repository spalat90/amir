import { describe, expect, it } from "vitest";
import { ownerId } from "@/shared/kernel/owner";
import { safeReturnPath } from "../../domain/return-path";
import { FakeAuth } from "../../testing/fake-auth";
import { SignIn } from "./use-case";

const ID = ownerId("11111111-1111-4111-8111-111111111111");
const auth = () => new FakeAuth().addAccount(ID, "duena@amir.test", "secreto123");

describe("SignIn", () => {
  it("signs in an existing account (spec: Valid credentials)", async () => {
    const fake = auth();
    const result = await new SignIn(fake).execute({ email: " Duena@AMIR.test ", password: "secreto123" });
    expect(result.ok).toBe(true);
    expect(await fake.currentOwner()).toEqual({ id: ID, email: "duena@amir.test" });
  });

  it("refuses a wrong password or an unknown email alike (spec: Wrong credentials)", async () => {
    const fake = auth();
    const wrongPassword = await new SignIn(fake).execute({ email: "duena@amir.test", password: "nope" });
    const unknownEmail = await new SignIn(fake).execute({ email: "otra@amir.test", password: "secreto123" });
    expect(wrongPassword).toEqual({ ok: false, error: { kind: "invalid-credentials" } });
    expect(unknownEmail).toEqual(wrongPassword);
    expect(await fake.currentOwner()).toBeNull();
  });

  it("asks for both fields", async () => {
    expect(await new SignIn(auth()).execute({ email: " ", password: "x" })).toEqual({
      ok: false,
      error: { kind: "missing-fields" },
    });
  });

  it("returns to the page asked for (spec: Return after signing in)", async () => {
    const fake = auth();
    await new SignIn(fake).execute({ email: "duena@amir.test", password: "secreto123" });
    expect(safeReturnPath("/movimientos")).toBe("/movimientos");
  });
});
