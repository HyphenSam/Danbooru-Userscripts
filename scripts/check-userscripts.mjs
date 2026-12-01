// Checks the metadata block of every staged userscript: the update and download URLs must point
// at this repo, and a script that changed since the last commit must have a new @version, or
// userscript managers won't offer the update.
import { execFileSync } from "node:child_process";

const RAW_URL = "https://raw.githubusercontent.com/HyphenSam/Danbooru-Userscripts/master/";

export function parseMetadata(source) {
    const block = source.match(/\/\/ ==UserScript==([\s\S]*?)\/\/ ==\/UserScript==/);
    if (!block) return null;
    // Reversed so the first occurrence of a repeated key wins.
    return Object.fromEntries(
        [...block[1].matchAll(/^\/\/ @(\S+)[ \t]+(.+?)\s*$/gm)].map((m) => [m[1], m[2]]).reverse(),
    );
}

export function checkUserscript(fileName, source, headSource) {
    const meta = parseMetadata(source);
    if (!meta) return [`${fileName}: missing ==UserScript== block`];

    const url = RAW_URL + fileName;
    const errors = ["updateURL", "downloadURL"]
        .filter((key) => meta[key] !== url)
        .map((key) => `${fileName}: @${key} should be ${url}`);

    if (!meta.version) {
        errors.push(`${fileName}: missing @version`);
    } else if (
        headSource !== null &&
        headSource !== source &&
        parseMetadata(headSource)?.version === meta.version
    ) {
        errors.push(`${fileName}: changed without bumping @version (still ${meta.version})`);
    }
    return errors;
}

function gitShow(object) {
    try {
        return execFileSync("git", ["show", object], {
            encoding: "utf8",
            stdio: ["ignore", "pipe", "ignore"],
        });
    } catch {
        return null;
    }
}

if (import.meta.main) {
    const files = execFileSync("git", ["ls-files", "*.user.js"], { encoding: "utf8" })
        .split("\n")
        .filter(Boolean);
    const errors = files.flatMap((file) =>
        checkUserscript(file, gitShow(`:${file}`), gitShow(`HEAD:${file}`)),
    );
    errors.forEach((error) => {
        console.error(error);
    });
    process.exitCode = errors.length > 0 ? 1 : 0;
}
