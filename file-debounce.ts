export class FileDebounce<Key> {
	private timers = new Map<Key, ReturnType<typeof setTimeout>>();
	private disposed = false;

	constructor(private delayMs: number) {}

	schedule(key: Key, callback: () => void): boolean {
		if (this.disposed) return false;
		const replaced = this.cancel(key);
		const timer = setTimeout(() => {
			this.timers.delete(key);
			callback();
		}, this.delayMs);
		this.timers.set(key, timer);
		return replaced;
	}

	cancel(key: Key): boolean {
		const timer = this.timers.get(key);
		if (timer === undefined) return false;
		clearTimeout(timer);
		this.timers.delete(key);
		return true;
	}

	dispose(): void {
		this.disposed = true;
		for (const timer of this.timers.values()) clearTimeout(timer);
		this.timers.clear();
	}
}
