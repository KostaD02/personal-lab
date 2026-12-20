#!/usr/bin/env node
// * guide: https://konstantinedatunishvili.com/blog/n8n-auto-pr-review/ | source: https://github.com/KostaD02/personal-lab/tree/main/scripts/autodev
// * launched detached by n8n: node job.js review <owner/repo> <number> [author]
"use strict";
const fs = require("fs"),
  path = require("path"),
  crypto = require("crypto");
const { spawnSync, spawn } = require("child_process");

const WORK = "/home/node/work";
const PROJECT = "/home/node/pr-review"; // * every session runs from here so cloudcli lists them under one project; the worktree is granted with --add-dir
const CLAUDE = "/home/node/.local/bin/claude";
const MODEL = "claude-opus-5-5";
const EFFORT = "high";
const LOGIN = "YOUR_LOGIN";
const MARKER = "<!-- automatic action from YOUR_LOGIN -->";
const STATUS = "<!-- review status -->"; // marks the "Picked up for review" note, which no agent should answer
const TIMEOUT = { review: 1800 };
const TOOLS = { review: "Bash,Read,Grep,Glob,Agent,Skill" };
// ? Pairs of strings on purpose: an owner with a hyphen is not a valid bare key
const TOKENS = Object.fromEntries([
  ["your_login", "GH_TOKEN_PERSONAL"],
  ["your_org", "GH_TOKEN_ORG"],
]);
const TABLE = fs
  .readFileSync(path.join(__dirname, ".jobs-table-id"), "utf8")
  .trim();
const REPOS = fs
  .readFileSync(path.join(__dirname, ".review-repos-table-id"), "utf8")
  .trim();

const [kind, repo = "", numArg, author = ""] = process.argv.slice(2);
const number = Number(numArg);
const RECONCILE = kind === "reconcile" || kind === "prune"; // both take no repo
const SCOPE = RECONCILE ? repo || "all" : "";
const [owner, name] = RECONCILE ? ["all", SCOPE] : repo.split("/");
if (
  !RECONCILE &&
  (!TOOLS[kind] ||
    !/^[A-Za-z0-9-]{1,39}\/[A-Za-z0-9._-]{1,100}$/.test(repo) ||
    !Number.isInteger(number) ||
    number < 1)
) {
  console.error(
    "usage: job.js review <owner/repo> <number> [author] | job.js reconcile review",
  );
  process.exit(2);
}
const tokenFor = (o) => process.env[TOKENS[String(o).toLowerCase()] || ""];
const token = tokenFor(owner);
if (!RECONCILE && !token) {
  console.error(`no token for owner ${owner}`);
  process.exit(2);
}

fs.mkdirSync(`${WORK}/logs`, { recursive: true });
const logFile = `${WORK}/logs/${kind}-${name}-${RECONCILE ? 0 : number}-${new Date().toISOString().replace(/[:.]/g, "-")}.log`;
const log = (...a) =>
  fs.appendFileSync(logFile, `[${new Date().toISOString()}] ${a.join(" ")}\n`);
const env = {
  ...process.env,
  GH_TOKEN: token,
  PATH: `${process.env.PATH}:/home/node/.local/bin`,
  GIT_TERMINAL_PROMPT: "0",
};
const sh = (cmd, cwd, ok = false, extraEnv = {}) => {
  log("$", cmd);
  const r = spawnSync("sh", ["-c", cmd], {
    cwd,
    env: { ...env, ...extraEnv },
    encoding: "utf8",
    maxBuffer: 64 << 20,
  });
  if (r.stdout.trim()) log(r.stdout.trim());
  if (r.stderr.trim()) log(r.stderr.trim());
  if (r.status !== 0 && !ok)
    throw new Error(
      `command failed (${r.status}): ${cmd}\n${(r.stderr || r.stdout).slice(-500)}`,
    );
  return r.status === 0 ? r.stdout.trim() : null;
};

// n8n data tables
const api = async (method, p, body) => {
  const r = await fetch(`${process.env.N8N_URL}/api/v1${p}`, {
    method,
    headers: {
      "X-N8N-API-KEY": process.env.N8N_API_KEY,
      "Content-Type": "application/json",
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const t = await r.text();
  if (!r.ok)
    throw new Error(`n8n ${method} ${p} ${r.status}: ${t.slice(0, 300)}`);
  return t ? JSON.parse(t) : null;
};
const filt = (o) => ({
  type: "and",
  filters: Object.entries(o).map(([columnName, value]) => ({
    columnName,
    condition: "eq",
    value,
  })),
});
const jobs = async (o) =>
  (
    await api(
      "GET",
      `/data-tables/${TABLE}/rows?filter=${encodeURIComponent(JSON.stringify(filt(o)))}`,
    )
  ).data || [];
const insert = async (data) => {
  const nonce = crypto.randomUUID();
  await api("POST", `/data-tables/${TABLE}/rows`, {
    data: [
      {
        ...data,
        session: data.session || crypto.randomUUID(),
        rounds: data.rounds || 0,
        nonce,
        pid: process.pid,
      },
    ],
  });
  return (await jobs({ nonce }))[0];
};
const update = (id, data) =>
  api("PATCH", `/data-tables/${TABLE}/rows/update`, {
    filter: filt({ id }),
    data,
  });

const prState = () =>
  sh(
    `gh pr view ${number} -R ${repo} --json state -q .state`,
    undefined,
    true,
  ) || "UNKNOWN";
const prompt = (file, vars) =>
  fs
    .readFileSync(path.join(__dirname, "prompts", file), "utf8")
    .replace(/\{\{(\w+)\}\}/g, (_, k) => String(vars[k] ?? ""));
const runClaude = (text, dir, extra = [], title = "") => {
  fs.mkdirSync(PROJECT, { recursive: true });
  const cwd = PROJECT;
  extra = ["--add-dir", dir, ...(title ? ["-n", title] : []), ...extra];
  log(`claude (${kind}) in ${cwd} with ${dir}`);
  if (process.env.AUTODEV_DRY) log("dry run, prompt:\n" + text);
  const r = process.env.AUTODEV_DRY
    ? { status: 0, stdout: process.env.AUTODEV_DRY, stderr: "", signal: null }
    : spawnSync(
        CLAUDE,
        [
          "-p",
          "--model",
          MODEL,
          "--effort",
          EFFORT,
          "--output-format",
          "text",
          "--allowedTools",
          TOOLS[kind],
          ...extra,
        ],
        {
          cwd,
          env,
          input: text,
          encoding: "utf8",
          timeout: TIMEOUT[kind] * 1000,
          maxBuffer: 64 << 20,
        },
      );
  log(`claude exit ${r.status} ${r.signal || ""}`);
  log(r.stdout || "");
  if (r.stderr) log("stderr: " + r.stderr);
  const out = r.stdout || "";
  return {
    ...r,
    result: (out.match(/^RESULT:.*$/m) ||
      out.match(/^VERDICT:.*$/m) || [""])[0].slice(0, 500),
    posted: (
      (out.match(/^POSTED:(.*)$/m) || ["", ""])[1].match(/\d{5,}/g) || []
    ).join(","),
  };
};
const outcome = (r) =>
  r.status === 0 && r.result ? "done" : r.signal ? "timeout" : "failed";

// one note per requested review: created, edited in place, deleted once the review is posted
let statusId = "";
const editStatus = (full, id, text, extraEnv = {}) =>
  sh(
    `gh api -X PATCH repos/${full}/issues/comments/${id} -f body="$BODY" -q .id`,
    undefined,
    true,
    { ...extraEnv, BODY: `${MARKER}\n${STATUS}\n\n${text}` },
  );
const status = (text) => {
  if (statusId) return editStatus(repo, statusId, text);
  statusId =
    sh(
      `gh api repos/${repo}/issues/${number}/comments -f body="$BODY" -q .id`,
      undefined,
      true,
      { BODY: `${MARKER}\n${STATUS}\n\n${text}` },
    ) || "";
};
const clearStatus = () => {
  if (
    statusId &&
    sh(
      `gh api -X DELETE repos/${repo}/issues/comments/${statusId}`,
      undefined,
      true,
    ) === null
  )
    status("The review is done.");
  statusId = "";
};

const alive = (j) => !j.pid || fs.existsSync("/proc/" + j.pid);
const active = (j) => ["queued", "running"].includes(j.status) && alive(j);
const sweep = async (rows) => {
  for (const j of rows)
    if (["queued", "running"].includes(j.status) && !alive(j)) {
      log(
        `job ${j.id} is ${j.status} but its process ${j.pid} is gone, marking failed`,
      );
      await update(j.id, { status: "failed", note: "process gone" });
      j.status = "failed";
      if (j.kind === "review" && j.posted)
        editStatus(
          j.repo,
          j.posted,
          "The review was interrupted. Request it again to retry.",
          { GH_TOKEN: tokenFor(j.repo.split("/")[0]) },
        );
    }
  return rows;
};
async function review() {
  const requested = !!author; // only the re-request review button passes an author
  const notOpen = () => {
    const state = prState();
    if (state === "OPEN") return false;
    log(`skip: PR is ${state}`);
    if (requested && ["CLOSED", "MERGED"].includes(state))
      status(`No point in reviewing a ${state.toLowerCase()} PR.`);
    return true;
  };
  if (notOpen()) return;
  const headSha =
    sh(
      `gh pr view ${number} -R ${repo} --json headRefOid -q .headRefOid`,
      undefined,
      true,
    ) || "";
  // a request re-reviews a head that was already reviewed, but never doubles a review that is still running
  if (
    headSha &&
    (await jobs({ repo, pr: number, kind })).some(
      (j) =>
        j.seen === headSha && (requested ? active(j) : j.status !== "failed"),
    )
  ) {
    if (requested) status("A review of this commit is already running.");
    return log(`skip: head ${headSha.slice(0, 7)} already has a review job`);
  }
  const job = await insert({
    repo,
    pr: number,
    kind,
    status: "running",
    seen: headSha,
  });
  // two triggers in the same second both get here (a CODEOWNERS request arrives together with "opened"); the older row wins
  if (
    headSha &&
    (await jobs({ repo, pr: number, kind })).some(
      (j) => j.id < job.id && j.seen === headSha && active(j),
    )
  ) {
    await update(job.id, {
      status: "skipped",
      seen: "",
      note: "duplicate trigger",
    });
    clearStatus();
    return log("skip: another review of this head started first");
  }
  if (requested) {
    status("Picked up for review.");
    if (statusId) await update(job.id, { posted: statusId });
  }
  const r = runClaude(
    prompt("review.md", {
      repo,
      number,
      request: requested
        ? `- **Requested review**: @${author} explicitly asked for this review. Post a review even if one by YOUR_LOGIN already covers the current head; the "post nothing" rule below then applies only to a closed PR. Take the replies and discussion since the last review into account, and do not repeat findings that are already open: refer to them in the summary. A "Picked up for review" comment is this automation\'s status note: ignore it and leave it alone.\n`
        : "",
      url: `https://github.com/${repo}/pull/${number}`,
    }),
    process.env.HOME,
    ["--no-session-persistence"],
    `${name} PR #${number} review`,
  );
  if (requested) {
    const end = outcome(r);
    if (end !== "done")
      status(
        `The review ${end === "timeout" ? "timed out" : "failed"}. Request it again to retry.`,
      );
    else if (!/^VERDICT:\s*SKIPPED/.test(r.result)) clearStatus();
    else if (!notOpen()) status("The review ended without posting anything.");
  }
  await update(job.id, {
    status: outcome(r),
    note: r.result || (r.stderr || r.stdout || "").slice(-400),
  });
}

const allRows = async () => {
  let rows = [],
    cursor = "";
  for (;;) {
    const page = await api(
      "GET",
      `/data-tables/${TABLE}/rows${cursor ? "?cursor=" + cursor : ""}`,
    );
    rows = rows.concat(page.data || []);
    if (!page.nextCursor) return rows;
    cursor = page.nextCursor;
  }
};
const del = (o) =>
  api(
    "DELETE",
    `/data-tables/${TABLE}/rows/delete?filter=${encodeURIComponent(JSON.stringify(filt(o)))}`,
  );
const LOG_KEEP_DAYS = 14;
// * only the reconcile logs: ~192 a day and almost always empty, while the job logs are the record of what the agents did
function pruneLogs() {
  const cutoff = Date.now() - LOG_KEEP_DAYS * 86400000;
  const dir = `${WORK}/logs`;
  let removed = 0;
  for (const f of fs.readdirSync(dir)) {
    if (!/^reconcile-.*\.log$/.test(f)) continue;
    try {
      if (fs.statSync(`${dir}/${f}`).mtimeMs < cutoff) {
        fs.unlinkSync(`${dir}/${f}`);
        removed++;
      }
    } catch (e) {
      log(`prune: cannot remove ${f}: ${e.message}`);
    }
  }
  log(
    `prune: removed ${removed} reconcile logs older than ${LOG_KEEP_DAYS} days`,
  );
}

async function prune() {
  const rows = await allRows();
  const byRepo = {};
  for (const r of rows) (byRepo[r.repo] = byRepo[r.repo] || []).push(r);
  let removed = 0;
  for (const [full, list] of Object.entries(byRepo)) {
    const tok = tokenFor(full.split("/")[0]);
    if (!tok) {
      log(`prune: no token for ${full}, keeping its rows`);
      continue;
    }
    if (list.some(active)) {
      log(`prune: ${full} still has active jobs, skipping`);
      continue;
    }
    for (const pr of [...new Set(list.filter((r) => r.pr).map((r) => r.pr))]) {
      const state = sh(
        `gh pr view ${pr} -R ${full} --json state -q .state`,
        undefined,
        true,
        { GH_TOKEN: tok },
      );
      if (state === "MERGED" || state === "CLOSED") {
        const n = list.filter((r) => r.pr === pr).length;
        await del({ repo: full, pr });
        removed += n;
        log(`prune: ${full}#${pr} is ${state}, removed ${n} rows`);
      }
    }
  }
  log(`prune: removed ${removed} rows, ${rows.length - removed} left`);
  pruneLogs();
}

async function reconcile() {
  const now = new Date();
  if (now.getUTCHours() === 3 && now.getUTCMinutes() < 15) await prune(); // once a day, first tick after 03:00 UTC
  const launch = (k, r, n) => {
    log(`launch ${k} ${r} #${n}`);
    spawn(process.execPath, [__filename, k, r, String(n)], {
      detached: true,
      stdio: "ignore",
      env: process.env,
    }).unref();
  };
  for (const r of (await api("GET", `/data-tables/${REPOS}/rows`)).data || []) {
    const tok = tokenFor(r.repo.split("/")[0]);
    if (!tok || !/^[A-Za-z0-9-]+\/[A-Za-z0-9._-]+$/.test(r.repo)) {
      log(`skip ${r.repo}: no token or bad repo name`);
      continue;
    }
    if (r.review === true) {
      for (const line of (
        sh(
          `gh pr list -R ${r.repo} --state open --json number,isDraft,headRefOid -q '.[] | select(.isDraft | not) | "\\(.number) \\(.headRefOid)"'`,
          undefined,
          true,
          { GH_TOKEN: tok },
        ) || ""
      )
        .split("\n")
        .filter(Boolean)) {
        const [n, head] = line.split(" ");
        const done = await sweep(
          await jobs({ repo: r.repo, pr: Number(n), kind: "review" }),
        );
        if (done.some(active)) continue; // one at a time per PR
        if (!done.some((j) => j.seen === head && j.status !== "failed"))
          launch("review", r.repo, Number(n)); // no review for the current head yet
      }
    }
  }
}

({ review, reconcile, prune })
  [kind]()
  .then(() => log("end"))
  .catch((e) => {
    log("error: " + (e.stack || e));
    if (statusId) status("The review failed. Request it again to retry.");
    process.exitCode = 1;
  });
