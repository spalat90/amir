import { ESLint } from "eslint";
import { describe, expect, it } from "vitest";

// The boundaries in eslint.config.mjs, checked on code that breaks them on purpose.
// The paths need not exist: the rules match by path.
const eslint = new ESLint();

async function violations(filePath: string, code: string): Promise<string[]> {
  const [result] = await eslint.lintText(code, { filePath });
  return result.messages
    .filter((message) => message.ruleId === "no-restricted-imports")
    .map((message) => message.message);
}

describe("architecture boundaries", () => {
  it("keeps frameworks and the ORM out of the domain", async () => {
    const found = await violations(
      "src/contexts/inventory/domain/product.ts",
      'import { sql } from "drizzle-orm";\nimport { z } from "zod";\nexport const a = [sql, z];\n',
    );
    expect(found).toHaveLength(2);
  });

  it("keeps infrastructure out of the domain", async () => {
    const found = await violations(
      "src/contexts/inventory/domain/product.ts",
      'import { db } from "../infrastructure/db";\nexport const a = db;\n',
    );
    expect(found).toHaveLength(1);
  });

  it("lets slices reach another context only through its public API", async () => {
    const bad = await violations(
      "src/contexts/marketplace/features/compare-stock/query.ts",
      'import { Product } from "@/contexts/inventory/domain/product";\nexport const a = Product;\n',
    );
    const good = await violations(
      "src/contexts/marketplace/features/compare-stock/query.ts",
      'import { ListProducts } from "@/contexts/inventory/public-api";\nexport const a = ListProducts;\n',
    );
    expect(bad).toHaveLength(1);
    expect(good).toHaveLength(0);
  });

  it("lets adapters reach another context only through its public API", async () => {
    const found = await violations(
      "src/contexts/marketplace/infrastructure/inventory-gateway.ts",
      'import { DrizzleProducts } from "@/contexts/inventory/infrastructure/drizzle-products";\nexport const a = DrizzleProducts;\n',
    );
    expect(found).toHaveLength(1);
  });

  it("keeps slices away from adapters", async () => {
    const found = await violations(
      "src/contexts/inventory/features/adjust-stock/use-case.ts",
      'import { DrizzleProducts } from "../../infrastructure/drizzle-products";\nexport const a = DrizzleProducts;\n',
    );
    expect(found).toHaveLength(1);
  });

  it("keeps the shared kernel pure", async () => {
    const found = await violations(
      "src/shared/kernel/clock.ts",
      'import { readFileSync } from "node:fs";\nexport const a = readFileSync;\n',
    );
    expect(found).toHaveLength(1);
  });
});

describe("the privileged connection stays in the composition root", () => {
  it("forbids getDb and asOwner inside a context, but allows the Db type", async () => {
    const bad = await violations(
      "src/contexts/inventory/infrastructure/drizzle-repositories.ts",
      'import { getDb } from "@/server/db";\nexport const a = getDb;\n',
    );
    const typeOnly = await violations(
      "src/contexts/inventory/infrastructure/drizzle-repositories.ts",
      'import type { Db } from "@/server/db";\nexport type A = Db;\n',
    );
    const inSlice = await violations(
      "src/contexts/inventory/features/change-stock/use-case.ts",
      'import { asOwner } from "@/server/db";\nexport const a = asOwner;\n',
    );
    expect(bad).toHaveLength(1);
    expect(typeOnly).toHaveLength(0);
    expect(inSlice).toHaveLength(1);
  });
});
