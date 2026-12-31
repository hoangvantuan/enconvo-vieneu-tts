import assert from "node:assert/strict";
import { test } from "node:test";
// @ts-expect-error: a plain script without types
import { nextVersion } from "../scripts/next-version.mjs";

test("the version follows the commits", () => {
    assert.equal(nextVersion("", []), "1.0.0");
    assert.equal(nextVersion("1.2.3", ["Merge pull request #1", "fix: a"]), "1.2.4");
    assert.equal(nextVersion("1.2.3", ["fix: a", "feat(voices): b"]), "1.3.0");
    assert.equal(nextVersion("1.2.3", ["feat: a", "refactor!: b"]), "2.0.0");
    assert.equal(nextVersion("1.2.3", ["fix: a\n\nBREAKING CHANGE: b"]), "2.0.0");
    assert.equal(nextVersion("1.2.3", ["Update a file"]), "1.2.4");
});
