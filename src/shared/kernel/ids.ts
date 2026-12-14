export type Id<Brand extends string> = string & { readonly __brand: Brand };

export function newId<Brand extends string>(): Id<Brand> {
  return crypto.randomUUID() as Id<Brand>;
}
