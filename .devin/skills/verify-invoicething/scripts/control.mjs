#!/usr/bin/env node
/* global Buffer, clearTimeout, console, fetch, process, setTimeout, window */
// Launches and drives an isolated Pare Invoice for verification. See ../SKILL.md.
import { execFileSync, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import { createRequire } from "node:module";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseEnv } from "node:util";

const PLAYWRIGHT_VERSION = "1.66.1";
// Pinned so runs are repeatable. Finding the newest one also uses GitHub's
// anonymous API, whose limit is shared by everyone on the same CI address.
const CONVEX_BACKEND_VERSION = "precompiled-2026-12-21-26984c6";
const DRIVE_SECONDS = 120;
const SEED = "migrations/seedMockDashboardData:seedMockDashboardData";
const SEED_YEAR = "migrations/seedWrappedYear:seedWrappedYear";
const DEPLOYMENT = "anonymous-agent";

const repo = execFileSync("git", ["rev-parse", "--show-toplevel"], {
	cwd: path.dirname(fileURLToPath(import.meta.url)),
	encoding: "utf8",
}).trim();
// One run per checkout, so separate worktrees can be verified side by side.
const runId = createHash("sha256").update(repo).digest("hex").slice(0, 8);
const root = path.join(os.tmpdir(), "verify-invoicething");
const runDir = path.join(root, "runs", runId);
const evidenceDir = path.join(root, "evidence", runId);
const cacheDir = path.join(os.homedir(), ".cache", "verify-invoicething");
const clerkFile = path.join(cacheDir, "clerk.json");
const stateFile = path.join(runDir, "state.json");
const externalId = `verify-invoicething-${runId}`;
const testEmail = `verify-${runId}+clerk_test@example.com`;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const git = (...args) =>
	execFileSync("git", args, { cwd: repo, encoding: "utf8" }).trim();
const readState = () =>
	fs.existsSync(stateFile)
		? JSON.parse(fs.readFileSync(stateFile, "utf8"))
		: null;
const saveState = (state) =>
	fs.writeFileSync(stateFile, JSON.stringify(state, null, 2));

async function waitFor(what, seconds, check) {
	const deadline = Date.now() + seconds * 1000;
	while (Date.now() < deadline) {
		const value = await check().catch(() => null);
		if (value) return value;
		await sleep(250);
	}
	throw new Error(`Timed out after ${seconds}s waiting for ${what}`);
}

async function clerkApi(clerk, method, route, body) {
	const response = await fetch(`https://api.clerk.com/v1${route}`, {
		method,
		headers: {
			...(clerk && { Authorization: `Bearer ${clerk.secretKey}` }),
			"Content-Type": "application/json",
		},
		body: body && JSON.stringify(body),
	});
	const result = await response.json();
	if (!response.ok) {
		throw Object.assign(
			new Error(
				`Clerk ${method} ${route.split("?")[0]} failed: ${response.status} ${JSON.stringify(result.errors)}`,
			),
			{ status: response.status },
		);
	}
	return result;
}

/**
 * A keyless Clerk instance used only for verification, so runs need no Clerk
 * keys and never touch the project's own users. It is created once and cached.
 */
async function loadClerk() {
	let clerk = fs.existsSync(clerkFile)
		? JSON.parse(fs.readFileSync(clerkFile, "utf8"))
		: await createClerkInstance();
	let templates;
	try {
		templates = await clerkApi(clerk, "GET", "/jwt_templates");
	} catch (error) {
		// Clerk removes unclaimed instances. Anything else is worth stopping for.
		if (![401, 403, 404].includes(error.status)) throw error;
		clerk = await createClerkInstance();
		templates = [];
	}
	if (!templates.some(({ name }) => name === "convex")) {
		await clerkApi(clerk, "POST", "/jwt_templates", {
			name: "convex",
			claims: { aud: "convex", userId: "{{user.id}}" },
			lifetime: 3600,
		});
	}
	return clerk;
}

/** Saved straight away, because Clerk limits how often these can be created. */
async function createClerkInstance() {
	let instance;
	for (let attempt = 1; !instance; attempt++) {
		try {
			instance = await clerkApi(null, "POST", "/accountless_applications");
		} catch (error) {
			if (error.status !== 429 || attempt === 4) throw error;
			console.log("Clerk is limiting new instances. Trying again in 30s.");
			await sleep(30_000);
		}
	}
	const host = Buffer.from(instance.publishable_key.split("_")[2], "base64")
		.toString()
		.replace("$", "");
	const clerk = {
		publishableKey: instance.publishable_key,
		secretKey: instance.secret_key,
		issuer: `https://${host}`,
	};
	fs.mkdirSync(cacheDir, { recursive: true });
	fs.writeFileSync(clerkFile, JSON.stringify(clerk, null, 2), { mode: 0o600 });
	return clerk;
}

async function deleteTestUsers(clerk) {
	const users = await clerkApi(
		clerk,
		"GET",
		`/users?external_id=${externalId}`,
	);
	for (const user of users) await clerkApi(clerk, "DELETE", `/users/${user.id}`);
	return users.length;
}

/** The Convex CLI, kept away from the checkout's .env.local and your login. */
function convexEnv() {
	const env = { ...process.env };
	for (const name of Object.keys(env)) {
		if (/CONVEX/.test(name)) delete env[name];
	}
	return {
		...env,
		HOME: path.join(runDir, "home"),
		CONVEX_AGENT_MODE: "anonymous",
		NODE_NO_WARNINGS: "1",
	};
}

const convexBin = path.join(repo, "node_modules/convex/bin/main.js");
const convex = (...args) =>
	execFileSync(process.execPath, [convexBin, ...args], {
		cwd: path.join(runDir, "convex-project"),
		env: convexEnv(),
		encoding: "utf8",
		stdio: ["ignore", "pipe", "pipe"],
	});

const startedAt = (pid) => {
	try {
		return execFileSync("ps", ["-o", "lstart=", "-p", String(pid)], {
			encoding: "utf8",
		}).trim();
	} catch {
		return null;
	}
};
const isOurs = ({ pid, started }) => startedAt(pid) === started;

function launch(state, name, command, args, options) {
	const log = fs.openSync(path.join(runDir, `${name}.log`), "a");
	const child = spawn(command, args, {
		...options,
		detached: true,
		stdio: ["ignore", log, log],
	});
	if (!child.pid) throw new Error(`Could not start ${name}: ${command}`);
	child.unref();
	state.processes[name] = { pid: child.pid, started: startedAt(child.pid) };
	saveState(state);
}

function freePort() {
	return new Promise((resolve, reject) => {
		const server = net.createServer().once("error", reject);
		server.listen(0, "127.0.0.1", () => {
			const { port } = server.address();
			server.close(() => resolve(port));
		});
	});
}

function findChrome() {
	const names = ["google-chrome", "chromium", "chromium-browser", "chrome"];
	const candidates = [
		process.env.VERIFY_CHROME,
		...(process.env.PATH ?? "")
			.split(path.delimiter)
			.flatMap((dir) => names.map((name) => path.join(dir, name))),
		"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
	];
	const found = candidates.find((file) => file && fs.existsSync(file));
	if (!found) throw new Error("No Chrome found. Set VERIFY_CHROME to its path.");
	return found;
}

/** Playwright lives in a cache, because the repo does not depend on it. */
function loadPlaywright() {
	const dir = path.join(cacheDir, `playwright-${PLAYWRIGHT_VERSION}`);
	if (!fs.existsSync(path.join(dir, "node_modules/playwright"))) {
		fs.mkdirSync(dir, { recursive: true });
		fs.writeFileSync(path.join(dir, "package.json"), '{"private":true}');
		execFileSync(
			"npm",
			[
				"install",
				"--no-audit",
				"--no-fund",
				"--ignore-scripts",
				`playwright@${PLAYWRIGHT_VERSION}`,
			],
			{ cwd: dir, stdio: ["ignore", "ignore", "inherit"] },
		);
	}
	const require = createRequire(path.join(dir, "package.json"));
	const { chromium, devices, webkit } = require("playwright");
	return {
		chromium,
		devices,
		webkit,
		expect: require("playwright/test").expect,
		cli: path.join(path.dirname(require.resolve("playwright/package.json")), "cli.js"),
	};
}

async function connect(state) {
	const { chromium, expect } = loadPlaywright();
	const browser = await chromium.connectOverCDP(
		`http://127.0.0.1:${state.debugPort}`,
	);
	const context = browser.contexts()[0];
	const page = context.pages()[0] ?? (await context.newPage());
	page.setDefaultTimeout(15_000);
	return { browser, context, page, expect: expect.configure({ timeout: 15_000 }) };
}

/** An emulated iPhone in Playwright's WebKit, signed in with Chrome's session. */
async function connectWebKit(state) {
	const { cli, devices, expect, webkit } = loadPlaywright();
	const executablePath = process.env.VERIFY_WEBKIT;
	if (!executablePath && !fs.existsSync(webkit.executablePath())) {
		execFileSync(process.execPath, [cli, "install", "webkit"], {
			stdio: ["ignore", "ignore", "inherit"],
		});
	}
	const chrome = await connect(state);
	const storageState = await chrome.context.storageState();
	await chrome.browser.close();
	const browser = await webkit.launch({ executablePath });
	const context = await browser.newContext({ ...devices["iPhone 15"], storageState });
	const page = await context.newPage();
	page.setDefaultTimeout(15_000);
	return { browser, context, page, expect: expect.configure({ timeout: 15_000 }) };
}

/**
 * New Clerk instances reject this app's Clerk SDK (Core 2) on the sign-in form,
 * so an Agent Task, Clerk's own login for test runs, creates the session.
 */
async function signIn(state, clerk) {
	const { url } = await clerkApi(clerk, "POST", "/agents/tasks", {
		on_behalf_of: { user_id: state.clerkUserId },
		permissions: "*",
		agent_name: "verify-invoicething",
		task_description: "Verify a local Pare Invoice checkout",
		redirect_url: `${state.appUrl}/dashboard`,
		session_max_duration_in_seconds: 8 * 60 * 60,
	});
	const { browser, page, expect } = await connect(state);
	try {
		await page.goto(url);
		// A new user is asked for an invoice design first
		await expect(
			page.getByRole("heading", { name: /^(Dashboard|Choose how)/, level: 1 }),
		).toBeVisible({ timeout: 60_000 });
	} catch (error) {
		// The URL signs in whoever opens it, so keep it out of logs.
		throw new Error(error.message.replaceAll(url, "<sign-in URL>"));
	} finally {
		await browser.close();
	}
}

async function start(args) {
	if (readState()) {
		throw new Error(
			`A run already exists for this checkout. Use "doctor" to check it or "stop" to end it.`,
		);
	}
	if (!fs.existsSync(convexBin)) {
		throw new Error("Dependencies missing. Run: pnpm install --frozen-lockfile");
	}
	const clerk = await loadClerk();
	const chrome = findChrome();
	loadPlaywright();

	const project = path.join(runDir, "convex-project");
	const home = path.join(runDir, "home");
	const sharedConvexCache = path.join(os.homedir(), ".cache/convex");
	fs.mkdirSync(project, { recursive: true });
	fs.mkdirSync(path.join(home, ".cache"), { recursive: true });
	fs.mkdirSync(sharedConvexCache, { recursive: true });
	fs.symlinkSync(sharedConvexCache, path.join(home, ".cache/convex"));
	for (const name of ["node_modules", "package.json", "convex.json"]) {
		fs.symlinkSync(path.join(repo, name), path.join(project, name));
	}

	const state = { repo, commit: git("rev-parse", "HEAD"), processes: {} };
	saveState(state);

	try {
		// Creating a deployment rewrites convex/_generated even with codegen off, so
		// create it with an empty folder and link the checkout's functions after.
		const functions = path.join(project, "convex");
		fs.mkdirSync(functions);
		// Configure the empty deployment before loading auth.config.ts. Setting
		// the issuer during the first real push can miss Convex's retry watcher.
		fs.writeFileSync(path.join(project, "clerk-issuer"), clerk.issuer);
		convex(
			"dev",
			"--once",
			"--run-sh",
			"node node_modules/convex/bin/main.js env set CLERK_JWT_ISSUER_DOMAIN < clerk-issuer",
			"--typecheck",
			"disable",
			"--local",
			"--local-backend-version",
			CONVEX_BACKEND_VERSION,
		);
		fs.rmSync(functions, { recursive: true });
		fs.symlinkSync(path.join(repo, "convex"), functions);
		launch(
			state,
			"convex",
			process.execPath,
			[
				convexBin,
				"dev",
				"--typecheck",
				"disable",
				"--codegen",
				"disable",
				"--tail-logs",
				"always",
				"--local",
				"--local-backend-version",
				CONVEX_BACKEND_VERSION,
			],
			{ cwd: project, env: convexEnv() },
		);
		await waitFor("Convex functions to be pushed", 60, async () =>
			convex("function-spec").includes("seedMockDashboardData"),
		);
		state.convexUrl = parseEnv(
			fs.readFileSync(path.join(project, ".env.local"), "utf8"),
		).VITE_CONVEX_URL;
		if (!state.convexUrl?.startsWith("http://127.0.0.1:")) {
			throw new Error(`Expected a local Convex URL, got ${state.convexUrl}`);
		}

		const port = await freePort();
		state.appUrl = `http://localhost:${port}`;
		launch(
			state,
			"app",
			process.execPath,
			[
				path.join(repo, "node_modules/vite/bin/vite.js"),
				"dev",
				"--port",
				String(port),
				"--strictPort",
			],
			{
				cwd: repo,
				// Shell variables win over .env files, so these replace the real ones.
				env: {
					...process.env,
					VITE_CONVEX_URL: state.convexUrl,
					VITE_PUBLIC_CONVEX_URL: state.convexUrl,
					VITE_CLERK_PUBLISHABLE_KEY: clerk.publishableKey,
					VITE_PUBLIC_CLERK_DOMAIN: "",
					VITE_CLERK_DOMAIN: "",
					CLERK_SECRET_KEY: clerk.secretKey,
					VITE_PUBLIC_POSTHOG_PROJECT_TOKEN: "",
					VITE_POSTHOG_TOKEN: "",
				},
			},
		);
		await waitFor("the app to respond", 90, async () =>
			(await (await fetch(state.appUrl)).text()).includes("Pare Invoice"),
		);

		const profile = path.join(runDir, "chrome");
		launch(
			state,
			"browser",
			chrome,
			[
				"--headless=new",
				"--remote-debugging-port=0",
				`--user-data-dir=${profile}`,
				"--window-size=1440,1000",
				"--no-first-run",
				"--no-default-browser-check",
				"about:blank",
			],
			{},
		);
		state.debugPort = await waitFor("Chrome", 30, async () =>
			Number(
				fs
					.readFileSync(path.join(profile, "DevToolsActivePort"), "utf8")
					.split("\n")[0],
			),
		);
		saveState(state);

		await deleteTestUsers(clerk);
		const user = await clerkApi(clerk, "POST", "/users", {
			external_id: externalId,
			email_address: [testEmail],
			skip_password_requirement: true,
			first_name: "Verify",
			last_name: runId,
		});
		state.clerkUserId = user.id;
		saveState(state);
		await signIn(state, clerk);

		if (!args.includes("--empty")) seed(state);
		state.ready = true;
		saveState(state);
	} catch (error) {
		console.error(`Start failed. Logs: ${runDir}/*.log. Run "stop" to clean up.`);
		throw error;
	}
	console.log(`Ready: ${state.appUrl} (evidence in ${evidenceDir})`);
}

function replaceTable(table, rows) {
	const file = path.join(runDir, "import.jsonl");
	fs.writeFileSync(file, rows.map((row) => JSON.stringify(row)).join("\n"));
	convex("import", "--table", table, "--replace", "--yes", file);
}

function emptyTables() {
	const tables = convex("data").trim().split(/\s+/);
	for (const table of tables.filter((name) => name !== "users")) {
		replaceTable(table, []);
	}
}

/** Empties every table except users, then seeds, so each journey starts equal. */
function reseed(state) {
	emptyTables();
	seed(state);
}

/** Settings saved before invoice designs existed. */
function removeDesign() {
	const settings = readTable("settings");
	for (const row of settings) delete row.invoiceDesign;
	replaceTable("settings", settings);
}

function seed(state) {
	convex(
		"run",
		SEED,
		JSON.stringify({ clerkId: state.clerkUserId, force: true }),
	);
}

/** Adds the whole of last year, plus the end of the one before. */
function seedYear(state) {
	const args = JSON.stringify({ clerkId: state.clerkUserId });
	return JSON.parse(convex("run", SEED_YEAR, args));
}

async function doctor() {
	const state = readState();
	if (!state) throw new Error('No run for this checkout. Run "start" first.');
	const checks = {
		"start finished": async () => state.ready,
		"this checkout": async () => state.repo === repo,
		"commit unchanged since start": async () =>
			state.commit === git("rev-parse", "HEAD"),
		"processes are ours": async () =>
			["convex", "app", "browser"].every((name) =>
				isOurs(state.processes[name]),
			),
		"Convex is the local deployment": async () =>
			(await (await fetch(`${state.convexUrl}/instance_name`)).text()) ===
			DEPLOYMENT,
		"last Convex push succeeded": async () =>
			fs
				.readFileSync(path.join(runDir, "convex.log"), "utf8")
				.split("\n")
				.findLast((line) => /functions ready!|Preparing Convex functions|[✖✘]/.test(line))
				?.includes("functions ready!"),
		"app is served and uses local Convex": async () => {
			const html = await (await fetch(state.appUrl)).text();
			return html.includes("Pare Invoice") && html.includes(state.convexUrl);
		},
		"signed in as the test user": async () => {
			const { browser, page } = await connect(state);
			try {
				await page.waitForFunction(() => window.Clerk?.loaded);
				return (
					(await page.evaluate(() => window.Clerk.user?.id)) ===
					state.clerkUserId
				);
			} finally {
				await browser.close();
			}
		},
	};
	let healthy = true;
	for (const [name, check] of Object.entries(checks)) {
		const passed = Boolean(await check().catch(() => false));
		healthy &&= passed;
		console.log(`${passed ? "ok  " : "FAIL"} ${name}`);
	}
	console.log(`app ${state.appUrl}  convex ${state.convexUrl}  logs ${runDir}`);
	if (!healthy) process.exitCode = 1;
}

async function drive(args) {
	const useWebKit = args.includes("--webkit");
	const driveSeconds = useWebKit ? 240 : DRIVE_SECONDS;
	const name = args.find((arg) => arg !== "--webkit");
	const state = readState();
	if (!state?.ready) throw new Error('No ready run. Run "start" first.');
	if (!/^[\w-]+(\/[\w-]+)*$/.test(name ?? "")) {
		throw new Error("Usage: drive [--webkit] <feature>/<step> < script.js");
	}
	const script = fs.readFileSync(0, "utf8");
	const dir = path.join(evidenceDir, name);
	fs.rmSync(dir, { recursive: true, force: true });
	fs.mkdirSync(dir, { recursive: true });
	fs.writeFileSync(path.join(dir, "script.js"), script);

	const lines = [];
	const log = (...values) => {
		const line = values
			.map((v) => (typeof v === "string" ? v : JSON.stringify(v)))
			.join(" ");
		lines.push(line);
		console.log(line);
	};
	const { browser, context, page, expect } = await (useWebKit
		? connectWebKit(state)
		: connect(state));
	if (useWebKit) log(`Playwright WebKit ${browser.version()}, emulated iPhone, not Safari`);
	page.on("console", (message) => {
		if (message.type() === "error") lines.push(`[console] ${message.text()}`);
	});
	page.on("pageerror", (error) => lines.push(`[pageerror] ${error.message}`));
	page.on("dialog", async (dialog) => {
		log(`[${dialog.type()}] ${dialog.message()}`);
		await dialog.accept();
	});

	const shot = async (label) => {
		await page.screenshot({ path: path.join(dir, `${label}.png`) });
		fs.writeFileSync(
			path.join(dir, `${label}.aria.txt`),
			`${page.url()}\n${await page.locator("body").ariaSnapshot()}\n`,
		);
	};
	const goto = async (route, heading) => {
		await page.goto(state.appUrl + route);
		if (heading) {
			await expect(
				page.getByRole("heading", { name: heading, level: 1 }),
			).toBeVisible({ timeout: 30_000 });
		}
	};
	const db = (table) => readTable(table);
	const addYear = ({ replaceInvoices = false } = {}) => {
		if (replaceInvoices) {
			for (const table of ["claims", "lineItems", "invoices"]) {
				replaceTable(table, []);
			}
		}
		return seedYear(state);
	};
	const makeNew = async () => emptyTables();
	const makeOld = async () => removeDesign();
	const save = async (download) => {
		const file = path.join(dir, download.suggestedFilename());
		await download.saveAs(file);
		return file;
	};

	let failure;
	let timer;
	try {
		const AsyncFunction = (async () => {}).constructor;
		const scope = { page, context, expect, goto, shot, db, addYear, makeNew, makeOld, save, log, dir };
		await Promise.race([
			new AsyncFunction(...Object.keys(scope), script)(...Object.values(scope)),
			new Promise((_, reject) => {
				timer = setTimeout(
					() => reject(new Error(`Not finished after ${driveSeconds}s`)),
					driveSeconds * 1000,
				);
			}),
		]);
	} catch (error) {
		failure = error instanceof Error ? error : new Error(String(error));
		// The function that wraps the script adds two lines above it.
		const line = Number(failure.stack.match(/<anonymous>:(\d+):\d+/)?.[1]) - 2;
		const source = script.split("\n")[line - 1]?.trim();
		if (source) failure.message += `\nat script.js:${line}: ${source}`;
		lines.push(`FAILED ${failure.message}`);
	} finally {
		clearTimeout(timer);
	}
	await shot(failure ? "failure" : "final").catch(() => {});
	lines.push(failure ? "RESULT fail" : "RESULT pass");
	fs.writeFileSync(path.join(dir, "log.txt"), `${lines.join("\n")}\n`);
	await browser.close();
	console.log(`${failure ? "FAIL" : "PASS"} ${name}  evidence: ${dir}`);
	if (failure) throw failure;
}

function readTable(table) {
	const output = convex("data", table, "--limit", "1000", "--format", "jsonl");
	return output
		.split("\n")
		.filter((line) => line.startsWith("{"))
		.map((line) => JSON.parse(line));
}

async function stop() {
	const state = readState();
	const problems = [];
	for (const [name, proc] of Object.entries(state?.processes ?? {}).reverse()) {
		// The process group holds children such as the Convex backend binary.
		if (!isOurs(proc)) continue;
		process.kill(-proc.pid, "SIGTERM");
		await waitFor(`${name} to exit`, 10, async () => !startedAt(proc.pid)).catch(
			() => process.kill(-proc.pid, "SIGKILL"),
		);
	}
	// Without a cached instance there is no user to delete.
	if (fs.existsSync(clerkFile)) {
		try {
			console.log(`Deleted ${await deleteTestUsers(await loadClerk())} Clerk test user(s)`);
		} catch (error) {
			problems.push(`Clerk test user not deleted: ${error.message}`);
		}
	}
	fs.rmSync(runDir, { recursive: true, force: true, maxRetries: 5 });
	console.log(`Stopped. Evidence kept in ${evidenceDir}`);
	if (problems.length) throw new Error(problems.join("\n"));
}

const [command, ...args] = process.argv.slice(2);
const commands = {
	start,
	doctor,
	drive,
	stop,
	reseed: async () => {
		const state = readState();
		if (!state?.ready) throw new Error('No ready run. Run "start" first.');
		reseed(state);
		console.log("Data reset to the seed");
	},
	db: async ([table]) => {
		if (!readState()?.ready) throw new Error('No ready run. Run "start" first.');
		readTable(table).forEach((row) => console.log(JSON.stringify(row)));
	},
};
if (!Object.hasOwn(commands, command ?? "")) {
	console.error(
		"Usage: control.mjs start [--empty] | doctor | drive [--webkit] <feature>/<step> < script.js | db <table> | reseed | stop",
	);
	process.exit(2);
}
try {
	await commands[command](args);
	process.exit(process.exitCode ?? 0);
} catch (error) {
	console.error(error.message);
	process.exit(1);
}
