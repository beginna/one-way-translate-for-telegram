/**
 * A small "least recently used" cache: when it is full, the entry that was
 * used longest ago is removed. It can also be limited by total "weight"
 * (for example the number of characters), so that it cannot grow without bounds.
 */
export class LruCache<K, V> {
  private readonly map = new Map<K, V>();
  private weight = 0;

  constructor(
    private readonly maxEntries: number,
    private readonly maxWeight = Number.POSITIVE_INFINITY,
    private readonly weigh: (key: K, value: V) => number = () => 0,
  ) {}

  get(key: K): V | undefined {
    const value = this.map.get(key);
    if (value !== undefined) {
      // Move to the end = most recently used.
      this.map.delete(key);
      this.map.set(key, value);
    }
    return value;
  }

  set(key: K, value: V): void {
    this.remove(key);
    this.map.set(key, value);
    this.weight += this.weigh(key, value);
    while (this.map.size > this.maxEntries || (this.weight > this.maxWeight && this.map.size > 1)) {
      const oldest = this.map.entries().next();
      if (oldest.done) break;
      this.remove(oldest.value[0]);
    }
  }

  clear(): void {
    this.map.clear();
    this.weight = 0;
  }

  /** All entries, oldest first. */
  entries(): Array<[K, V]> {
    return Array.from(this.map.entries());
  }

  /** Adds entries (oldest first) without changing the order of newer ones. */
  load(entries: ReadonlyArray<readonly [K, V]>): void {
    for (const [key, value] of entries) if (!this.map.has(key)) this.set(key, value);
  }

  get size(): number {
    return this.map.size;
  }

  private remove(key: K): void {
    const value = this.map.get(key);
    if (value === undefined) return;
    this.weight -= this.weigh(key, value);
    this.map.delete(key);
  }
}
