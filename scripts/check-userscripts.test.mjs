import assert from "node:assert/strict";
import { test } from "node:test";
import { checkUserscript } from "./check-userscripts.mjs";

const URL = "https://raw.githubusercontent.com/HyphenSam/Danbooru-Userscripts/master/foo.user.js";

function script({ version = "1.0", updateURL = URL, downloadURL = URL, body = "" } = {}) {
    return [
        "// ==UserScript==",
        "// @name         Foo",
        version === null ? null : `// @version      ${version}`,
        updateURL === null ? null : `// @updateURL    ${updateURL}`,
        downloadURL === null ? null : `// @downloadURL  ${downloadURL}`,
        "// ==/UserScript==",
        body,
    ]
        .filter((line) => line !== null)
        .join("\n");
}

test("accepts a new script with correct URLs", () => {
    assert.deepEqual(checkUserscript("foo.user.js", script(), null), []);
});

test("accepts an unchanged script without a version bump", () => {
    assert.deepEqual(checkUserscript("foo.user.js", script(), script()), []);
});

test("accepts a changed script with a version bump", () => {
    const old = script({ version: "1.0" });
    const changed = script({ version: "1.1", body: "alert(1);" });
    assert.deepEqual(checkUserscript("foo.user.js", changed, old), []);
});

test("rejects a changed script without a version bump", () => {
    const changed = script({ body: "alert(1);" });
    assert.deepEqual(checkUserscript("foo.user.js", changed, script()), [
        "foo.user.js: changed without bumping @version (still 1.0)",
    ]);
});

test("rejects missing or wrong update and download URLs", () => {
    const source = script({ updateURL: null, downloadURL: `${URL}.old` });
    assert.deepEqual(checkUserscript("foo.user.js", source, null), [
        `foo.user.js: @updateURL should be ${URL}`,
        `foo.user.js: @downloadURL should be ${URL}`,
    ]);
});

test("rejects URLs pointing at another script", () => {
    assert.equal(checkUserscript("bar.user.js", script(), null).length, 2);
});

test("rejects a missing version", () => {
    assert.deepEqual(checkUserscript("foo.user.js", script({ version: null }), null), [
        "foo.user.js: missing @version",
    ]);
});

test("rejects a file without a metadata block", () => {
    const expected = ["foo.user.js: missing ==UserScript== block"];
    assert.deepEqual(checkUserscript("foo.user.js", "", null), expected);
    assert.deepEqual(checkUserscript("foo.user.js", "// ==UserScript==\n// @version 1.0", null), expected);
});

test("reads CRLF headers", () => {
    const source = script().replaceAll("\n", "\r\n");
    assert.deepEqual(checkUserscript("foo.user.js", source, null), []);
});

test("uses the first value of a repeated key", () => {
    const changed = script().replace("// ==/UserScript==", "// @version 2.0\n// ==/UserScript==");
    assert.deepEqual(checkUserscript("foo.user.js", changed, script()), [
        "foo.user.js: changed without bumping @version (still 1.0)",
    ]);
});

test("ignores @version text outside the metadata block", () => {
    const old = script({ body: "// @version 1.0" });
    const changed = script({ version: "1.1", body: "// @version 1.0" });
    assert.deepEqual(checkUserscript("foo.user.js", changed, old), []);
});
