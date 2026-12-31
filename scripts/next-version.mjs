// Prints the version to release after `last` (such as 1.2.3), from the commits since its tag:
// a breaking change raises the first number, a `feat` the second, anything else the third.
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

export const FIRST_VERSION = "1.0.0";

export function nextVersion(last, messages) {
    if (!last) return FIRST_VERSION;
    const [major, minor, patch] = last.split(".").map(Number);
    const type = /^(\w+)(\([^)]*\))?(!)?:/;
    if (messages.some((message) => type.exec(message)?.[3] || /^BREAKING[ -]CHANGE:/m.test(message))) return `${major + 1}.0.0`;
    if (messages.some((message) => type.exec(message)?.[1] === "feat")) return `${major}.${minor + 1}.0`;
    return `${major}.${minor}.${patch + 1}`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
    const last = process.argv[2] ?? "";
    const log = last ? execFileSync("git", ["log", "--format=%B%x00", `v${last}..HEAD`], { encoding: "utf8" }) : "";
    console.log(nextVersion(last, log.split("\0").map((message) => message.trim()).filter(Boolean)));
}
