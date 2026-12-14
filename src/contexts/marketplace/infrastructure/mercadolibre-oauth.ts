import "server-only";
import { createHash, randomBytes } from "node:crypto";
import type { Clock } from "@/shared/kernel/clock";
import { err, ok, type Result } from "@/shared/kernel/result";
import type { TokenSet } from "../domain/account";
import type { MeliError, MercadoLibreAuth, PkceSource } from "../domain/ports";
import { API, bearer, call, type HttpDeps } from "./mercadolibre-http";

const AUTHORIZE = "https://auth.mercadolibre.com.ar/authorization";

interface TokenResponse {
  access_token: string;
  refresh_token: string;
  expires_in: number;
}

/** Mercado Libre's OAuth for one application (Argentina). */
export class MercadoLibreOAuth implements MercadoLibreAuth {
  constructor(
    private readonly deps: HttpDeps & { clientId: string; clientSecret: string; redirectUri: string; clock: Clock },
  ) {}

  authorizeUrl({ state, codeChallenge }: { state: string; codeChallenge: string }): string {
    const params = new URLSearchParams({
      response_type: "code",
      client_id: this.deps.clientId,
      redirect_uri: this.deps.redirectUri,
      state,
      code_challenge: codeChallenge,
      code_challenge_method: "S256",
    });
    return `${AUTHORIZE}?${params}`;
  }

  exchange(code: string, codeVerifier: string): Promise<Result<TokenSet, MeliError>> {
    return this.token({ grant_type: "authorization_code", code, code_verifier: codeVerifier, redirect_uri: this.deps.redirectUri });
  }

  /** Spends the refresh token: Mercado Libre accepts each one once and returns a new pair. */
  refresh(refreshToken: string): Promise<Result<TokenSet, MeliError>> {
    return this.token({ grant_type: "refresh_token", refresh_token: refreshToken });
  }

  async whoAmI(accessToken: string): Promise<Result<{ sellerId: string; nickname: string }, MeliError>> {
    const me = await call<{ id: number; nickname: string }>(this.deps, `${API}/users/me`, { headers: bearer(accessToken) });
    return me.ok ? ok({ sellerId: String(me.value.id), nickname: me.value.nickname }) : me;
  }

  private async token(params: Record<string, string>): Promise<Result<TokenSet, MeliError>> {
    const body = new URLSearchParams({ client_id: this.deps.clientId, client_secret: this.deps.clientSecret, ...params });
    const result = await call<TokenResponse>(this.deps, `${API}/oauth/token`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body,
    });
    if (!result.ok) {
      // invalid_grant: a used, expired or revoked grant. Only reconnecting fixes it.
      if (result.error.kind === "rejected" && /invalid_grant/i.test(result.error.message)) return err({ kind: "needs-reauth" });
      return result;
    }
    const { access_token, refresh_token, expires_in } = result.value;
    return ok({
      accessToken: access_token,
      refreshToken: refresh_token,
      expiresAt: new Date(this.deps.clock.now().getTime() + expires_in * 1000),
    });
  }
}

/** PKCE (S256) and an unguessable state. */
export const nodePkce: PkceSource = {
  create() {
    const codeVerifier = randomBytes(48).toString("base64url");
    return {
      state: randomBytes(32).toString("base64url"),
      codeVerifier,
      codeChallenge: createHash("sha256").update(codeVerifier).digest("base64url"),
    };
  },
};
