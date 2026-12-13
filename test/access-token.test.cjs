const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { transformSync } = require("esbuild");

test("token refresh classifies network failures without modifying the error", async () => {
	const loaded = { exports: {} };
	let failure;
	let notices = 0;
	const mocks = {
		axios: { post: async () => { throw failure; } },
		obsidian: { Notice: class { constructor() { notices++; } } },
	};
	new Function("module", "exports", "require",
		transformSync(fs.readFileSync("access-token.ts", "utf8"), {
			loader: "ts", format: "cjs",
		}).code)(loaded, loaded.exports, (name) => mocks[name]);
	const { getAccessToken } = loaded.exports;

	failure = { code: "ERR_BAD_REQUEST" };
	assert.equal(await getAccessToken("synthetic", "unused", true), "error");
	assert.equal(failure.code, "ERR_BAD_REQUEST");
	assert.equal(notices, 0);

	failure = { code: "ERR_NETWORK" };
	assert.equal(await getAccessToken("synthetic", "unused", true), "network_error");
	assert.equal(await getAccessToken("synthetic", "unused", false), "error");
	assert.equal(notices, 2);
});
