#!/usr/bin/env node
/* global clearTimeout, console, process, setTimeout */
// Runs the journeys written in ../features against a started app. See ../SKILL.md.
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { stripVTControlCharacters } from "node:util";

const here = path.dirname(fileURLToPath(import.meta.url));
const control = path.join(here, "control.mjs");
const features = path.join(here, "../features");
// Longer than the limit inside "drive", which can still save evidence.
const COMMAND_SECONDS = 180;

/** Every documented journey, in the order it is written. */
function readJourneys() {
	return fs
		.readdirSync(features)
		.filter((file) => file.endsWith(".md") && file !== "README.md")
		.flatMap((file) => {
			const text = fs.readFileSync(path.join(features, file), "utf8");
			const found = [
				...text.matchAll(/^\$V drive (--webkit )?(\S+) <<'JS'\n([\s\S]*?)^JS$/gm),
			].map(([, webkit, name, script]) => ({ name, script, webkit }));
			// A journey that is empty or cannot be read must not count as passed.
			if (
				found.length !== (text.match(/^\$V drive /gm) ?? []).length ||
				found.some(({ script }) => !script.trim())
			) {
				throw new Error(`${file} has an empty or unreadable journey.`);
			}
			return found;
		});
}

/** The journeys for each argument, once each. An argument with none is an error. */
function select(journeys, wanted) {
	return [
		...new Set(
			wanted.flatMap((want) => {
				const found = journeys.filter(
					({ name }) => name === want || name.startsWith(`${want}/`),
				);
				if (!found.length) throw new Error(`No journey matches "${want}".`);
				return found;
			}),
		),
	];
}

function run(args, input = "") {
	return new Promise((resolve) => {
		const child = spawn(process.execPath, [control, ...args], {
			detached: true,
			stdio: ["pipe", "pipe", "pipe"],
		});
		let output = "";
		for (const stream of [child.stdout, child.stderr]) {
			stream.setEncoding("utf8").on("data", (chunk) => (output += chunk));
		}
		child.stdin.on("error", () => {}).end(input);
		const timer = setTimeout(() => {
			output += `\n"${args.join(" ")}" was stopped after ${COMMAND_SECONDS}s`;
			process.kill(-child.pid, "SIGKILL");
		}, (args.includes("--webkit") ? 300 : COMMAND_SECONDS) * 1000);
		child.on("close", (code) => {
			clearTimeout(timer);
			resolve({
				passed: code === 0,
				output: stripVTControlCharacters(output).trim(),
			});
		});
	});
}

const report = (text) => {
	if (process.env.GITHUB_STEP_SUMMARY) {
		fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${text}\n`);
	}
};
const annotate = (name, message) => {
	if (!process.env.GITHUB_ACTIONS) return;
	const escaped = message
		.replaceAll("%", "%25")
		.replaceAll("\r", "%0D")
		.replaceAll("\n", "%0A");
	console.log(`::error title=Journey failed (${name})::${escaped}`);
};

const wanted = process.argv.slice(2);
if (!wanted.length) {
	console.error("Usage: journeys.mjs <feature>[/<step>] ...");
	process.exit(2);
}
let journeys;
try {
	journeys = select(readJourneys(), wanted);
} catch (error) {
	console.error(error.message);
	process.exit(2);
}

const failed = [];
report("| Journey | Result | Time |\n| --- | --- | --- |");
for (const { name, script, webkit } of journeys) {
	const began = Date.now();
	let result = await run(["reseed"]);
	if (result.passed) result = await run(webkit ? ["drive", "--webkit", name] : ["drive", name], script);
	const seconds = `${Math.round((Date.now() - began) / 1000)}s`;
	console.log(`${result.passed ? "PASS" : "FAIL"} ${name} (${seconds})`);
	report(`| ${name} | ${result.passed ? "pass" : "**fail**"} | ${seconds} |`);
	if (!result.passed) {
		failed.push({ name, output: result.output });
		console.log(result.output);
		annotate(name, result.output.slice(-3000));
	}
}
for (const { name, output } of failed) {
	report(`\n### ${name}\n\n~~~~text\n${output.slice(-3000)}\n~~~~`);
}
console.log(`${journeys.length - failed.length} of ${journeys.length} passed`);
process.exit(failed.length ? 1 : 0);
