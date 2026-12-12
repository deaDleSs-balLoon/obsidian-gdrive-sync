const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const source = fs.readFileSync(path.join(__dirname, "../diagnostic-logger.js"), "utf8");
const loaded = { exports: {} };
vm.runInNewContext(source, { module: loaded, exports: loaded.exports, TextEncoder, Date, String, JSON, Object, Array, Error, RegExp, Promise });
const { DiagnosticLogger, isDiagnosticLogPath } = loaded.exports;
class MemoryAdapter {
	constructor() { this.files = new Map(); this.fail = false; }
	async exists(p) { if (this.fail) throw Error("disk failure"); return this.files.has(p); }
	async stat(p) { if (this.fail) throw Error("disk failure"); return { size: Buffer.byteLength(this.files.get(p) || "") }; }
	async write(p, data) { if (this.fail) throw Error("disk failure"); this.files.set(p, data); }
	async append(p, data) { if (this.fail) throw Error("disk failure"); this.files.set(p, (this.files.get(p) || "") + data); }
	async remove(p) { this.files.delete(p); }
	async rename(from, to) { this.files.set(to, this.files.get(from)); this.files.delete(from); }
}
test("level filtering and structured millisecond UTC format", async () => {
	const adapter = new MemoryAdapter(), logger = new DiagnosticLogger(adapter, () => "INFO");
	await logger.log("DEBUG", "sync", "hidden");
	await logger.log("INFO", "sync", "queued", { path: "folder/note.md", count: 2 });
	const row = JSON.parse(adapter.files.get("error-log-gdrive-plugin.md").trim());
	assert.match(row.timestamp, /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/);
	assert.equal(row.level, "INFO"); assert.equal(row.subsystem, "sync"); assert.equal(row.path, "folder/note.md"); assert.ok(row.opId);
});
test("redacts secret and note contents", async () => {
	const adapter = new MemoryAdapter(), logger = new DiagnosticLogger(adapter, () => "DEBUG");
	await logger.log("ERROR", "api", "failed", { accessToken: "secret", content: "private note", detail: "Bearer abc.def" });
	const row = JSON.parse(adapter.files.get("error-log-gdrive-plugin.md"));
	assert.equal(row.accessToken, "[REDACTED]"); assert.equal(row.content, "[REDACTED]"); assert.equal(row.detail, "Bearer [REDACTED]");
});
test("rotates bounded history", async () => {
	const adapter = new MemoryAdapter(), logger = new DiagnosticLogger(adapter, () => "INFO", { maxBytes: 180, rotations: 2 });
	for (let i = 0; i < 10; i++) await logger.log("INFO", "sync", `event-${i}`, { value: "x".repeat(35) });
	assert.ok(adapter.files.has("error-log-gdrive-plugin.md.1")); assert.ok(adapter.files.has("error-log-gdrive-plugin.md.2")); assert.ok(!adapter.files.has("error-log-gdrive-plugin.md.3"));
});
test("serializes concurrent writes without losing entries", async () => {
	const adapter = new MemoryAdapter(), logger = new DiagnosticLogger(adapter, () => "INFO");
	await Promise.all(Array.from({ length: 200 }, (_, i) => logger.log("INFO", "sync", `event-${i}`)));
	assert.equal(adapter.files.get("error-log-gdrive-plugin.md").trim().split("\n").length, 200);
});
test("swallows adapter failures", async () => {
	const adapter = new MemoryAdapter(); adapter.fail = true;
	const logger = new DiagnosticLogger(adapter, () => "ERROR");
	await assert.doesNotReject(logger.log("ERROR", "logger", "write-failure"));
});
test("routes error and verbose records to the compatible log files", async () => {
	const adapter = new MemoryAdapter();
	const logger = new DiagnosticLogger(adapter, () => "DEBUG", {
		fileForLevel: (level) => level === "ERROR" || level === "WARN" ? "error-log-gdrive-plugin.md" : "verbose-log-gdrive-plugin.md",
	});
	await Promise.all([
		logger.log("ERROR", "drive", "failed"),
		logger.log("DEBUG", "queue", "decision"),
	]);
	assert.equal(JSON.parse(adapter.files.get("error-log-gdrive-plugin.md")).level, "ERROR");
	assert.equal(JSON.parse(adapter.files.get("verbose-log-gdrive-plugin.md")).level, "DEBUG");
});
test("rotates each compatible log independently", async () => {
	const adapter = new MemoryAdapter();
	const logger = new DiagnosticLogger(adapter, () => "DEBUG", {
		maxBytes: 350,
		fileForLevel: (level) => level === "ERROR" ? "error-log-gdrive-plugin.md" : "verbose-log-gdrive-plugin.md",
	});
	for (let i = 0; i < 6; i++) {
		await logger.log("ERROR", "drive", `error-${i}`, { value: "e".repeat(30) });
		await logger.log("DEBUG", "sync", `debug-${i}`, { value: "d".repeat(30) });
	}
	assert.ok(adapter.files.has("error-log-gdrive-plugin.md.1"));
	assert.ok(adapter.files.has("verbose-log-gdrive-plugin.md.1"));
	assert.ok(adapter.files.get("error-log-gdrive-plugin.md.1").includes('"event":"error-'));
	assert.ok(adapter.files.get("verbose-log-gdrive-plugin.md.1").includes('"event":"debug-'));
});
test("recognizes current and rotated log paths", () => {
	assert.equal(isDiagnosticLogPath("error-log-gdrive-plugin.md"), true);
	assert.equal(isDiagnosticLogPath("folder/verbose-log-gdrive-plugin.md.3"), true);
	assert.equal(isDiagnosticLogPath("notes.md"), false);
});
