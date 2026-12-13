const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { transformSync } = require("esbuild");
const loaded = { exports: {} };
new Function("module", "exports", transformSync(fs.readFileSync("file-debounce.ts", "utf8"), {
	loader: "ts", format: "cjs",
}).code)(loaded, loaded.exports);
const { FileDebounce } = loaded.exports;
const wait = () => new Promise((resolve) => setTimeout(resolve, 40));

test("different files run independently and consecutive edits coalesce", async () => {
	const debounce = new FileDebounce(10);
	const result = [];
	assert.equal(debounce.schedule("a", () => result.push("obsolete")), false);
	assert.equal(debounce.schedule("b", () => result.push("b")), false);
	assert.equal(debounce.schedule("a", () => result.push("a")), true);
	await wait();
	assert.deepEqual(result, ["b", "a"]);
	assert.equal(debounce.cancel("a"), false);
});

test("rename preserves the pending edit and deletion cancels it", async () => {
	const debounce = new FileDebounce(10);
	const renamed = { path: "old.md" };
	const deleted = { path: "deleted.md" };
	const result = [];
	debounce.schedule(renamed, () => result.push(renamed.path));
	debounce.schedule(deleted, () => result.push(deleted.path));
	renamed.path = "new.md";
	assert.equal(debounce.cancel(deleted), true);
	await wait();
	assert.deepEqual(result, ["new.md"]);
});

test("unload clears pending timers and rejects new schedules", async () => {
	const debounce = new FileDebounce(10);
	let calls = 0;
	debounce.schedule("a", () => calls++);
	debounce.dispose();
	debounce.schedule("b", () => calls++);
	await wait();
	assert.equal(calls, 0);
});
