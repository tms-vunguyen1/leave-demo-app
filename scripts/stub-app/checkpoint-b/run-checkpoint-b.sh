#!/usr/bin/env bash
# Checkpoint B: real browser runs of the repo's codecept.conf.ts against scripts/stub-app/server.js.
#   1. run-workers 3, role qc with accounts [1,2,3]
#   2. same stub (sessions still alive) and the SAME cache dir, accounts reordered [3,1,2]
#   3. plain `codeceptjs run` (no workers), legacy config: one usernameEnv/passwordEnv pair
#   4. crash after trackCreatedData + test:cleanup-orphans deleting with the account that made the record
#   5. the CI matrix of ci.yml with its real commands (run-multiple smoke | plain run), disjoint slices,
#      and a plain run on an empty slice that must stop before any login
#   6. the two batches (E2E_BATCH=parallel | serial), serialTestCases and an account rule that pins an account;
#      the Allure results of those passes must name the account each test used
#   7. design verifications 3 (4 workers, 3 accounts), 4 (stored session removed between scenarios),
#      5 (the real `responsive` profile, 3 children) and the sharedAccount warning
#   8. control, informational only: the legacy pair shared by 3 workers while the stub kicks sessions
# Exit code 0 only when codeceptjs exits 0 AND every assertion in check.js holds for passes 1-3.
cd "$(dirname "$0")" || exit 1
HERE=$PWD
OUT=$HERE/output/checkpoint-b
rm -rf "$OUT" "$HERE/output/auth-storage" "$HERE/.test-data-seed-pending"; mkdir -p "$OUT"

export STUB_PORT=${STUB_PORT:-4010} STUB_KICK=1
export QC_1_EMAIL=qc1@stub.test QC_1_PASSWORD=pw1 QC_2_EMAIL=qc2@stub.test QC_2_PASSWORD=pw2 QC_3_EMAIL=qc3@stub.test QC_3_PASSWORD=pw3
export TEST_USER_EMAIL=qc1@stub.test TEST_USER_PASSWORD=pw1
export STUB_USERS="qc1@stub.test:pw1,qc2@stub.test:pw2,qc3@stub.test:pw3"
# The repo config registers ts-node itself; from this directory it would not find the repo tsconfig.
export TS_NODE_PROJECT="$(cd ../../.. && pwd)/tsconfig.json" TS_NODE_TRANSPILE_ONLY=true
export WEBSITE_URL=http://localhost:$STUB_PORT API_URL=http://localhost:$STUB_PORT HEADLESS=true

STUB=
start_stub() {
  node ../server.js > "$OUT/stub.$1.out" 2>&1 &
  STUB=$!
  for _ in $(seq 1 30); do curl -s "$WEBSITE_URL/login" >/dev/null && return; sleep 0.3; done
}
stop_stub() { [ -n "$STUB" ] && kill "$STUB" 2>/dev/null; wait "$STUB" 2>/dev/null; STUB=; }
trap stop_stub EXIT
events() { curl -s "$WEBSITE_URL/__state" | node -e 'let d="";process.stdin.on("data",c=>d+=c).on("end",()=>console.log(JSON.stringify(JSON.parse(d).events)))'; }

rc=0
pass() { # $1 label  $2 config file  $3 "check" or "info"  $4... codeceptjs command + args  (after --)
  local label=$1 cfg=$2 mode=$3; shift 3
  export CB_LOG="$OUT/$label.log"; : > "$CB_LOG"
  local before; before=$(events | node -e 'let d="";process.stdin.on("data",c=>d+=c).on("end",()=>console.log(JSON.parse(d).length))')
  PROJECT_CONFIG_PATH="$HERE/$cfg" npx codeceptjs "$@" -c "$HERE/codecept.conf.js" > "$OUT/$label.run.out" 2>&1
  local code=$?
  echo "codeceptjs $1 ... ($label): exit $code"
  grep -E "passed|failed|Account check|Error" "$OUT/$label.run.out" | head -5
  events | node -e "let d='';process.stdin.on('data',c=>d+=c).on('end',()=>console.log(JSON.stringify(JSON.parse(d).slice($before))))" > "$OUT/$label.events.json"
  [ "$mode" = info ] && return
  [ "$code" -eq 0 ] || rc=1
  node check.js "$CB_LOG" "$label" "$OUT/$label.events.json" $CHECK_FLAGS || rc=1
}

start_stub 1
CHECK_FLAGS=""
pass run1-original project.config.yaml check run-workers 3 --suites
pass run2-reordered project.reordered.yaml check run-workers 3 --suites

# Fresh stub and cache so the login counts of the single run start from zero.
stop_stub; rm -rf "$HERE/output/auth-storage"; start_stub 2
CHECK_FLAGS="--single"
pass run3-single-legacy project.legacy.yaml check run

# Crash: a UI-made record is tracked, then the process is killed (no teardown). The ledger is all
# that is left; test:cleanup-orphans runs in a plain process that resolves to a DIFFERENT account
# (QC_1) than the worker that created the record (QC_3, via ACCOUNT_SLICE_*).
echo; echo "== crash + test:cleanup-orphans"
rm -rf "$HERE/output/auth-storage" "$HERE/.test-data-seed-pending"
export CB_CRASH_LOG="$OUT/crash.json"; rm -f "$CB_CRASH_LOG"
CB_TESTS=./crash/*_test.js ACCOUNT_SLICE_TOTAL=3 ACCOUNT_SLICE_INDEX=2 PROJECT_CONFIG_PATH="$HERE/project.config.yaml" \
  npx codeceptjs run-workers 1 --suites -c "$HERE/codecept.conf.js" > "$OUT/crash.run.out" 2>&1
echo "killed run exit: $? (non-zero expected); ledger entries left: $(ls "$HERE/.test-data-seed-pending" 2>/dev/null | wc -l | tr -d ' ')"
PROJECT_CONFIG_PATH="$HERE/project.config.yaml" node -r "$TS_NODE_PROJECT/../node_modules/ts-node/register/transpile-only" "$HERE/../../../config/cleanupSeedOrphans.ts" > "$OUT/cleanup-orphans.out" 2>&1
echo "cleanup-orphans exit: $?"; sed 's/^/  /' "$OUT/cleanup-orphans.out" | tail -4
node -e '
const c = JSON.parse(require("fs").readFileSync(process.argv[1], "utf8"));
fetch(process.env.WEBSITE_URL + "/__state").then((r) => r.json()).then((s) => {
  const ok = s.events.includes(`delete ${c.id} by ${c.email}`);
  console.log(`record ${c.id} created by ${c.account} (${c.email}); deleted by it after the crash: ${ok ? "yes" : "NO"}`);
  console.log(`still on the stub: ${s.products[c.id] ? "YES (not cleaned)" : "no"}`);
  process.exit(ok && !s.products[c.id] ? 0 : 1);
});' "$CB_CRASH_LOG" || rc=1
left=$(ls "$HERE/.test-data-seed-pending" 2>/dev/null | wc -l | tr -d ' '); echo "ledger entries after cleanup: $left"; [ "$left" = 0 ] || rc=1

stop_stub; rm -rf "$HERE/output/auth-storage"; start_stub 3
# CI matrix as ci.yml sets it up, with the SAME commands: `test:smoke` = run-multiple smoke (slice 0 of 2)
# and `test:ci` = plain `codeceptjs run` (slice 1 of 2), at the same time, each with its own TEST_RUN_ID.
# Accounts QC_1, QC_2 | QC_3 must not overlap.
stop_stub; rm -rf "$HERE/output/auth-storage" "$HERE/.test-data-seed-pending"; start_stub 4
echo; echo "== ci-matrix simulation: test:smoke (slice 0/2) and test:ci (slice 1/2) running concurrently"
( CB_LOG="$OUT/matrix-smoke.log" CB_TESTS='./tests/cb1_test.js' ACCOUNT_SLICE_INDEX=0 ACCOUNT_SLICE_TOTAL=2 TEST_RUN_ID=run1-1-smoke \
  PROJECT_CONFIG_PATH="$HERE/project.config.yaml" npx codeceptjs run-multiple smoke -c "$HERE/codecept.conf.js" > "$OUT/matrix-smoke.run.out" 2>&1; echo $? > "$OUT/matrix-smoke.code" ) &
JOB_SMOKE=$!
( CB_LOG="$OUT/matrix-ci.log" CB_TESTS='./tests/cb{2,3}_test.js' ACCOUNT_SLICE_INDEX=1 ACCOUNT_SLICE_TOTAL=2 TEST_RUN_ID=run1-1-ci \
  PROJECT_CONFIG_PATH="$HERE/project.config.yaml" npx codeceptjs run -c "$HERE/codecept.conf.js" > "$OUT/matrix-ci.run.out" 2>&1; echo $? > "$OUT/matrix-ci.code" ) &
JOB_CI=$!
# Only the two jobs: a bare `wait` would also wait for the stub app running in the background.
wait "$JOB_SMOKE" "$JOB_CI"
echo "job smoke exit $(cat "$OUT/matrix-smoke.code"), job ci exit $(cat "$OUT/matrix-ci.code")"
[ "$(cat "$OUT/matrix-smoke.code")" = 0 ] && [ "$(cat "$OUT/matrix-ci.code")" = 0 ] || rc=1
node check-matrix.js "$OUT/matrix-smoke.log" "$OUT/matrix-ci.log" || rc=1

# An empty slice: one account declared, two jobs. The plain `run` of slice 1 has no account and must stop
# before any browser opens (no login of any kind reaches the stub).
stop_stub; rm -rf "$HERE/output/auth-storage" "$HERE/.test-data-seed-pending"; start_stub 5
echo; echo "== plain run on an empty slice (1 account, slice 1 of 2): must stop before any login"
export CB_LOG="$OUT/empty-slice.log"; : > "$CB_LOG"
ACCOUNT_SLICE_INDEX=1 ACCOUNT_SLICE_TOTAL=2 PROJECT_CONFIG_PATH="$HERE/project.oneaccount.yaml" npx codeceptjs run -c "$HERE/codecept.conf.js" > "$OUT/empty-slice.run.out" 2>&1
code=$?
grep -E "Account check failed|has 0 account" "$OUT/empty-slice.run.out" | head -2 | cut -c1-200
logins=$(events | grep -o -E '(ui|api)-login' | wc -l | tr -d ' ')
echo "exit $code (non-zero expected); logins that reached the stub: $logins (0 expected); scenarios logged: $(wc -l < "$CB_LOG" | tr -d ' ')"
# The stop must come from the preflight (one message, before any test starts), not from each scenario failing
# on its own after its browser was opened.
stopped_early=no
grep -q "Account check failed - this run cannot start" "$OUT/empty-slice.run.out" && ! grep -qE "passed, [0-9]+ failed|[0-9]+ failed" "$OUT/empty-slice.run.out" && stopped_early=yes
echo "stopped by the preflight before any test ran: $stopped_early"
{ [ "$code" -ne 0 ] && [ "$logins" = 0 ] && [ "$stopped_early" = yes ]; } || rc=1

# Two batches (npm run test:parallel / test:serial with the same E2E_BATCH): TC-CB-002 is serial by
# serialTestCases, TC-CB-003 is serial and pinned to QC_3 by an account rule, TC-CB-001 stays parallel.
stop_stub; rm -rf "$HERE/output/auth-storage" "$HERE/.test-data-seed-pending"; start_stub 6
echo; echo "== batches: E2E_BATCH=parallel run-workers 3, then E2E_BATCH=serial run"
export CB_LOG="$OUT/batch-parallel.log"; : > "$CB_LOG"
CB_ALLURE_DIR="$OUT/allure-parallel" E2E_BATCH=parallel PROJECT_CONFIG_PATH="$HERE/project.batches.yaml" npx codeceptjs run-workers 3 --suites -c "$HERE/codecept.conf.js" > "$OUT/batch-parallel.run.out" 2>&1
code1=$?
before=$(events | node -e 'let d="";process.stdin.on("data",c=>d+=c).on("end",()=>console.log(JSON.parse(d).length))')
export CB_LOG="$OUT/batch-serial.log"; : > "$CB_LOG"
CB_ALLURE_DIR="$OUT/allure-serial" E2E_BATCH=serial PROJECT_CONFIG_PATH="$HERE/project.batches.yaml" npx codeceptjs run -c "$HERE/codecept.conf.js" > "$OUT/batch-serial.run.out" 2>&1
code2=$?
events | node -e "let d='';process.stdin.on('data',c=>d+=c).on('end',()=>console.log(JSON.stringify(JSON.parse(d).slice($before))))" > "$OUT/batch-serial.events.json"
echo "batch 1 exit $code1, batch 2 exit $code2"; grep -hE "passed|failed" "$OUT/batch-parallel.run.out" "$OUT/batch-serial.run.out" | head -2
{ [ "$code1" = 0 ] && [ "$code2" = 0 ]; } || rc=1
node check-batches.js "$OUT/batch-parallel.log" "$OUT/batch-serial.log" "$OUT/batch-serial.events.json" || rc=1
# The Allure report names the account every test used (env var names only).
node check-allure.js "$OUT/allure-parallel" TC-CB-001='*' || rc=1
node check-allure.js "$OUT/allure-serial" TC-CB-002=QC_1_EMAIL TC-CB-003=QC_3_EMAIL || rc=1

# A rule that names an account outside this job's slice must stop the batch before any test runs.
echo; echo "== account rule naming an account outside the slice (slice 1 of 3 = QC_1 only, rule pins QC_3)"
export CB_LOG="$OUT/batch-slice.log"; : > "$CB_LOG"
E2E_BATCH=serial ACCOUNT_SLICE_INDEX=0 ACCOUNT_SLICE_TOTAL=3 PROJECT_CONFIG_PATH="$HERE/project.batches.yaml" npx codeceptjs run -c "$HERE/codecept.conf.js" > "$OUT/batch-slice.run.out" 2>&1
code=$?
grep -E "Account check failed|not in this job" "$OUT/batch-slice.run.out" | head -2 | cut -c1-190
echo "exit $code (non-zero expected); scenarios that ran: $(wc -l < "$CB_LOG" | tr -d ' ') (0 expected)"
{ [ "$code" -ne 0 ] && [ "$(wc -l < "$CB_LOG" | tr -d ' ')" = 0 ] && grep -q "not in this job's slice" "$OUT/batch-slice.run.out"; } || rc=1

# Serial/pinned tests in a PARALLEL run that was not told to leave them out (no E2E_BATCH, like test:responsive):
# 3 children would run TC-CB-003 at once on the same pinned account. Must stop before any login.
echo; echo "== run-multiple with 3 children whose grep includes a pinned serial test (no E2E_BATCH)"
export CB_LOG="$OUT/batch-guard.log"; : > "$CB_LOG"
guard_before=$(events | node -e 'let d="";process.stdin.on("data",c=>d+=c).on("end",()=>console.log(JSON.parse(d).length))')
PROJECT_CONFIG_PATH="$HERE/project.batches.yaml" npx codeceptjs run-multiple cb3viewports -c "$HERE/codecept.conf.js" > "$OUT/batch-guard.run.out" 2>&1
code=$?
guard_logins=$(events | node -e "let d='';process.stdin.on('data',c=>d+=c).on('end',()=>console.log(JSON.parse(d).slice($guard_before).filter((e)=>/login/.test(e)).length))")
grep -E "must not run in parallel" "$OUT/batch-guard.run.out" | head -1 | cut -c1-230
echo "exit $code (non-zero expected); logins that reached the stub: $guard_logins (0 expected); scenarios that ran: $(wc -l < "$CB_LOG" | tr -d ' ') (0 expected)"
{ [ "$code" -ne 0 ] && [ "$guard_logins" = 0 ] && [ "$(wc -l < "$CB_LOG" | tr -d ' ')" = 0 ] && grep -q "must not run in parallel" "$OUT/batch-guard.run.out"; } || rc=1

# Verification 3 of the design: more workers than accounts, with a real browser setup. By test (no --suites) so
# that 4 workers really get 4 non-empty groups.
stop_stub; rm -rf "$HERE/output/auth-storage" "$HERE/.test-data-seed-pending"; start_stub 7
echo; echo "== run-workers 4 with 3 accounts: must stop with a clear message before any login"
export CB_LOG="$OUT/four-workers.log"; : > "$CB_LOG"
PROJECT_CONFIG_PATH="$HERE/project.config.yaml" npx codeceptjs run-workers 4 -c "$HERE/codecept.conf.js" > "$OUT/four-workers.run.out" 2>&1
code=$?
grep -E "Role \"qc\" has" "$OUT/four-workers.run.out" | head -1 | cut -c1-200
four_logins=$(events | grep -o -E '(ui|api)-login' | wc -l | tr -d ' ')
echo "exit $code (non-zero expected); logins that reached the stub: $four_logins (0 expected); scenarios that ran: $(wc -l < "$CB_LOG" | tr -d ' ') (0 expected)"
{ [ "$code" -ne 0 ] && [ "$four_logins" = 0 ] && grep -q "has 3 account(s) but this run needs 4" "$OUT/four-workers.run.out"; } || rc=1

# Verification 4 of the design: remove the stored session of an account between two scenarios (slice 2 of 3
# = QC_2 only); the next scenario logs in again as QC_2 and nobody else.
stop_stub; rm -rf "$HERE/output/auth-storage" "$HERE/.test-data-seed-pending"; start_stub 8
echo; echo "== remove an account's stored session between two scenarios"
export CB_LOG="$OUT/cookie.log"; : > "$CB_LOG"
CB_TESTS='./cookie/*_test.js' ACCOUNT_SLICE_INDEX=1 ACCOUNT_SLICE_TOTAL=3 PROJECT_CONFIG_PATH="$HERE/project.config.yaml" npx codeceptjs run -c "$HERE/codecept.conf.js" > "$OUT/cookie.run.out" 2>&1
code=$?
echo "exit $code"; { [ "$code" = 0 ] && node check-extra.js cookie "$CB_LOG"; } || rc=1

# Verification 5 of the design: the repo's real `responsive` profile (3 viewports = 3 children at once).
stop_stub; rm -rf "$HERE/output/auth-storage" "$HERE/.test-data-seed-pending"; start_stub 9
echo; echo "== test:responsive (run-multiple responsive, 3 children at once)"
export CB_LOG="$OUT/responsive.log"; : > "$CB_LOG"
CB_TESTS='./tests/cb1_test.js' PROJECT_CONFIG_PATH="$HERE/project.config.yaml" npx codeceptjs run-multiple responsive -c "$HERE/codecept.conf.js" > "$OUT/responsive.run.out" 2>&1
code=$?
echo "exit $code"; { [ "$code" = 0 ] && node check-extra.js responsive "$CB_LOG"; } || rc=1

# Verification 6: a role declared sharedAccount warns when several workers use it. The stub does not kick
# sessions here (STUB_KICK=0): the point is the warning, not the collision (the control pass shows that).
stop_stub; rm -rf "$HERE/output/auth-storage" "$HERE/.test-data-seed-pending"; STUB_KICK=0 start_stub 10
echo; echo "== sharedAccount role used by 3 workers: warning, and every worker on the first account"
export CB_LOG="$OUT/shared.log"; : > "$CB_LOG"
PROJECT_CONFIG_PATH="$HERE/project.shared.yaml" npx codeceptjs run-workers 3 --suites -c "$HERE/codecept.conf.js" > "$OUT/shared.run.out" 2>&1
code=$?
grep -E "\[accounts\] warning" "$OUT/shared.run.out" | head -1 | cut -c1-200
shared_accounts=$(grep -o '"account":"[A-Z_0-9]*"' "$CB_LOG" | sort -u | tr '\n' ' ')
echo "exit $code; accounts used: $shared_accounts"
{ [ "$code" = 0 ] && grep -q "used by 3 workers but all of them share one account (sharedAccount: true)" "$OUT/shared.run.out" && [ "$shared_accounts" = '"account":"QC_1_EMAIL" ' ]; } || rc=1

stop_stub; rm -rf "$HERE/output/auth-storage"; start_stub 3
echo; echo "== control (informational): legacy pair shared by 3 workers, stub kicks sessions"
pass control-shared-3-workers project.legacy.yaml info run-workers 3 --suites
echo "scenarios logged: $(wc -l < "$OUT/control-shared-3-workers.log" | tr -d ' ') of 9; ui-login events: $(grep -o 'ui-login' "$OUT/control-shared-3-workers.events.json" | wc -l | tr -d ' ')"

echo
echo "slot -> account, original : $(cat "$OUT/run1-original.log.mapping.json" 2>/dev/null)"
echo "slot -> account, reordered: $(cat "$OUT/run2-reordered.log.mapping.json" 2>/dev/null)"
exit $rc
