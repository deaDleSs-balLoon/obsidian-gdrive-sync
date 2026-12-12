const LEVELS = { ERROR: 0, WARN: 1, INFO: 2, DEBUG: 3 };
const BASE_FILE = "error-log-gdrive-plugin.md";
const MAX_BYTES = 512 * 1024;
const ROTATIONS = 3;
const SECRET_KEY = /(token|authorization|secret|password|credential|cookie|content|body)/i;

function redact(value, key = "") {
	if (SECRET_KEY.test(key)) return "[REDACTED]";
	if (value instanceof Error) return { name: value.name, message: redactString(value.message), stack: redactString(value.stack || "") };
	if (typeof value === "string") return redactString(value);
	if (Array.isArray(value)) return value.map((item) => redact(item));
	if (value && typeof value === "object") {
		const safe = {};
		for (const [childKey, child] of Object.entries(value)) safe[childKey] = redact(child, childKey);
		return safe;
	}
	return value;
}

function redactString(value) {
	return String(value)
		.replace(/Bearer\s+[A-Za-z0-9._~+\/-]+=*/gi, "Bearer [REDACTED]")
		.replace(/(access_token|refresh_token|client_secret|authorization)(\s*[=:]\s*)[^\s&,]+/gi, "$1$2[REDACTED]")
		.slice(0, 8192);
}

class DiagnosticLogger {
	constructor(adapter, getLevel, options = {}) {
		this.adapter = adapter;
		this.getLevel = getLevel;
		this.file = options.file || BASE_FILE;
		this.fileForLevel = options.fileForLevel || (() => this.file);
		this.maxBytes = options.maxBytes || MAX_BYTES;
		this.rotations = options.rotations === undefined ? ROTATIONS : options.rotations;
		this.tails = new Map();
		this.sequence = 0;
	}
	log(level, subsystem, event, fields = {}) {
		try {
			const normalizedLevel = String(level).toUpperCase();
			const threshold = LEVELS[String(this.getLevel() || "INFO").toUpperCase()];
			if (LEVELS[normalizedLevel] === undefined || threshold === undefined || LEVELS[normalizedLevel] > threshold) return Promise.resolve();
			const record = {
				timestamp: new Date().toISOString(), level: normalizedLevel,
				subsystem: String(subsystem).slice(0, 80),
				opId: `${Date.now().toString(36)}-${(++this.sequence).toString(36)}`,
				event: String(event).slice(0, 160), ...redact(fields),
			};
			const line = `${JSON.stringify(record)}\n`;
			const file = this.fileForLevel(normalizedLevel);
			const tail = this.tails.get(file) || Promise.resolve();
			const next = tail.then(() => this.append(line, file)).catch(() => undefined);
			this.tails.set(file, next);
			return next;
		} catch (_) {
			return Promise.resolve();
		}
	}
	async append(line, file = this.file) {
		try {
			const stat = await this.adapter.stat(file).catch(() => null);
			if (stat && stat.size + new TextEncoder().encode(line).length > this.maxBytes) await this.rotate(file);
			if (await this.adapter.exists(file)) await this.adapter.append(file, line);
			else await this.adapter.write(file, line);
		} catch (_) {
			// Diagnostics must never affect sync behavior or recursively log their own failures.
		}
	}
	async rotate(file = this.file) {
		const oldest = `${file}.${this.rotations}`;
		if (await this.adapter.exists(oldest)) await this.adapter.remove(oldest);
		for (let index = this.rotations - 1; index >= 1; index--) {
			const source = `${file}.${index}`;
			if (await this.adapter.exists(source)) await this.adapter.rename(source, `${file}.${index + 1}`);
		}
		if (await this.adapter.exists(file)) await this.adapter.rename(file, `${file}.1`);
	}
}
function isDiagnosticLogPath(path) {
	return /(^|\/)(error-log-gdrive-plugin|verbose-log-gdrive-plugin)(\.md)?(\.\d+)?$/i.test(path);
}
module.exports = { DiagnosticLogger, isDiagnosticLogPath, redact, MAX_BYTES, ROTATIONS };
