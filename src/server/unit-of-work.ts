import "server-only";
import type { OwnerId } from "@/shared/kernel/owner";
import type { UnitOfWork } from "@/shared/kernel/unit-of-work";
import { asOwner, type Db } from "./db";

/** Runs work in one transaction as the owner (RLS applies), with repositories bound to it. */
export class OwnerUnitOfWork<Repos> implements UnitOfWork<Repos> {
  constructor(
    private readonly ownerId: OwnerId,
    private readonly bind: (tx: Db) => Repos,
    private readonly db?: Db,
  ) {}

  run<T>(work: (repos: Repos) => Promise<T>): Promise<T> {
    return asOwner(this.ownerId, (tx) => work(this.bind(tx)), this.db);
  }
}
