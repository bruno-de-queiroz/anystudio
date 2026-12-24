/* A cache with a limit: pictures and meshes are large. The one unused longest goes first */
export class Cache<V> {
  private readonly items = new Map<string, V>();
  constructor(
    readonly limit: number,
    private readonly drop?: (value: V) => void,
  ) {}

  get size(): number {
    return this.items.size;
  }

  has(key: string): boolean {
    return this.items.has(key);
  }

  get(key: string): V | undefined {
    const value = this.items.get(key);
    if (value !== undefined) {
      this.items.delete(key);
      this.items.set(key, value);
    }
    return value;
  }

  set(key: string, value: V): V {
    const old = this.items.get(key);
    if (old !== undefined && old !== value) this.drop?.(old);
    this.items.delete(key);
    this.items.set(key, value);
    for (const [first, v] of this.items) {
      if (this.items.size <= this.limit) break;
      this.items.delete(first);
      this.drop?.(v);
    }
    return value;
  }

  delete(key: string): void {
    this.items.delete(key);
  }

  clear(): void {
    for (const v of this.items.values()) this.drop?.(v);
    this.items.clear();
  }
}
