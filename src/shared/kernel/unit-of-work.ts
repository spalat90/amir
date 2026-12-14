/** Port: runs work atomically with repositories bound to one transaction. */
export interface UnitOfWork<Repos> {
  run<T>(work: (repos: Repos) => Promise<T>): Promise<T>;
}
