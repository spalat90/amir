import { describe, expect, it } from "vitest";
import { ownerId } from "@/shared/kernel/owner";
import { FakeAuth } from "../../testing/fake-auth";
import { CurrentOwner } from "../current-owner/query";
import { SignIn } from "../sign-in/use-case";
import { SignOut } from "./use-case";

describe("SignOut", () => {
  it("ends the session, so the owner must sign in again (spec: Signing out)", async () => {
    const auth = new FakeAuth().addAccount(ownerId("11111111-1111-4111-8111-111111111111"), "a@amir.test", "pw");
    await new SignIn(auth).execute({ email: "a@amir.test", password: "pw" });
    expect((await new CurrentOwner(auth).execute()).ok).toBe(true);

    await new SignOut(auth).execute();

    expect(await new CurrentOwner(auth).execute()).toEqual({ ok: false, error: { kind: "signed-out" } });
  });
});
