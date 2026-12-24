// Info: Process containment for test, bundle, Playwright and fire children
// (D43). A child that runs away on memory - five node processes were killed
// by macOS Jetsam at ~375 GB in about 90 s - cannot be stopped by a
// procedural rule, so the run itself gets a wrapper that watches the whole
// process tree once a second and kills it first.
//
// What it counts is each process's footprint (resident plus compressed plus
// swapped memory), never resident size alone: under pressure the system
// compresses a runaway's pages as fast as they are allocated and resident
// size stays small (`guard-memory.js`; 2026-11-17: 367 GB with 2.1 GB
// resident passed a 3 GB resident ceiling). It also ends the run when the
// operating system reports critical memory pressure (`killed pressure`).
//
// Usage: node scripts/guard.js [--seconds N] [--proc-mb N] [--tree-mb N] [--sample-ms N] [--log FILE] -- <command> [args...]
// Defaults: seconds 1800 (GUARD_SECONDS), proc-mb 6144 (GUARD_PROC_MB),
// tree-mb 12288 (GUARD_TREE_MB), log _test/test-results/last-run.log
// (GUARD_LOG). Kills exit 137 (memory, pressure) or 124 (time); the child's own exit
// code otherwise (1 on a signal). The child's stdout and stderr go to the
// log file and their last 60 lines are replayed to stderr when the run
// ends; stdin stays inherited so an interactive child still works. When
// `ps` is unavailable the guard logs once and keeps running the child -
// containment degrades, it never blocks a run.
//
// Every kill appends one line to _test/test-results/guard.log, resolved
// from this file's repo root rather than the caller's cwd and led by the
// time of the kill, so a line can be matched to the run that caused it.
// A pid once seen under the child stays watched after a reparent, so a
// detached grandchild that outlives its parent still counts against the
// ceilings and still dies; the run ends only when every seen pid is gone.

/* eslint-disable superloom/utils-primitives -- a script of the repository has no Lib.Utils in scope */

import { execFileSync, spawn } from 'node:child_process';
import { appendFileSync, closeSync, mkdirSync, openSync, writeSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { StringDecoder } from 'node:string_decoder';
import { fileURLToPath } from 'node:url';

import { getFootprints, getMemoryVerdict, isPressureCritical, mergeMemory } from './guard-memory.js';

const REPO_ROOT = fileURLToPath(new URL('..', import.meta.url));
const LOG_FILE = join(REPO_ROOT, '_test', 'test-results', 'guard.log');
const TAIL_LINES = 60;


/********************************************************************
Parse one numeric option value; reject anything not a positive finite
number so a malformed invocation fails fast instead of silently running
with defaults.

@param {String} name  - Option name for the error message
@param {String} value - Raw value

@return {Number} - The parsed number
*********************************************************************/
function numberOption (name, value) {

  // Read the value as a number
  const parsed = Number(value);

  // Stop at once on a value that is not usable
  if (!Number.isFinite(parsed) || parsed <= 0) {
    process.stderr.write('guard: ' + name + ' expects a positive number, got "' + value + '"\n');
    process.exit(2);
  }

  // Return the parsed value
  return parsed;

}


const args = process.argv.slice(2);
const separator = args.indexOf('--');
if (separator === -1 || separator === args.length - 1) {
  process.stderr.write('usage: node scripts/guard.js [--seconds N] [--proc-mb N] [--tree-mb N] [--sample-ms N] [--log FILE] -- <command> [args...]\n');
  process.exit(2);
}

let seconds = numberOption('--seconds', process.env.GUARD_SECONDS || 1800);
let procMb = numberOption('--proc-mb', process.env.GUARD_PROC_MB || 6144);
let treeMb = numberOption('--tree-mb', process.env.GUARD_TREE_MB || 12288);
let sampleMs = numberOption('--sample-ms', process.env.GUARD_SAMPLE_MS || 1000);
let logFile = process.env.GUARD_LOG === undefined
  ? join(REPO_ROOT, '_test', 'test-results', 'last-run.log')
  : resolve(process.env.GUARD_LOG);
const options = args.slice(0, separator);
for (let index = 0; index < options.length; index += 1) {
  // Split the option into its name and its value
  const option = options[index];
  const pair = option.split('=');
  const name = pair[0];
  const value = pair.length > 1 ? pair.slice(1).join('=') : options[index + 1];

  // Skip the value when it is an argument of its own
  if (pair.length === 1) {
    index += 1;
  }

  // Set the limit the option names
  if (name === '--seconds') {
    seconds = numberOption(name, value);
  } else if (name === '--proc-mb') {
    // Set the ceiling of one process
    procMb = numberOption(name, value);
  } else if (name === '--tree-mb') {
    // Set the ceiling of the whole tree
    treeMb = numberOption(name, value);
  } else if (name === '--sample-ms') {
    // Set the time between two samples
    sampleMs = numberOption(name, value);
  } else if (name === '--log') {
    // Stop at once when the path is missing
    if (value === undefined || value === '') {
      process.stderr.write('guard: --log expects a file path\n');
      process.exit(2);
    }

    // Take the path from the caller's own folder
    logFile = resolve(value);
  } else {
    process.stderr.write('guard: unknown option ' + option + '\n');
    process.exit(2);
  }
}

const command = args[separator + 1];
const commandArgs = args.slice(separator + 2);

// The child gets a 4 GB old-space ceiling unless its environment already
// names one (verify's fire step pins 3072 and must keep it)
const env = { ...process.env };
if (!/max-old-space-size/.test(env.NODE_OPTIONS || '')) {
  env.NODE_OPTIONS = ((env.NODE_OPTIONS || '') + ' --max-old-space-size=4096').trim();
}

// stdout and stderr are piped, never inherited: every chunk goes to the
// log file (truncated each run) and to a bounded tail replayed at the
// end; stdin stays inherited so an interactive child still works
let logFd;
try {
  mkdirSync(dirname(logFile), { recursive: true });
  logFd = openSync(logFile, 'w');
} catch (error) {
  // Without a log the run has no record, so stop before the child starts
  process.stderr.write('guard: cannot open ' + logFile + ' for writing: ' + error.message + '\n');
  process.exit(2);
}

const child = spawn(command, commandArgs, { stdio: ['inherit', 'pipe', 'pipe'], detached: true, env: env });
const started = Date.now();
let settled = false;
let psWarned = false;
let lastOrder = [child.pid];
let childDone = false;
let childCode = null;
let childSignal = null;
const seen = new Set();
const tail = [];
const decoder = new StringDecoder('utf8');
let pending = '';


/********************************************************************
Append one chunk of child output to the log file and to the bounded
tail. The log gets every byte; the tail keeps the last TAIL_LINES
complete lines, so the guard holds no unbounded buffer.

@param {Buffer} chunk - Child output
*********************************************************************/
function record (chunk) {

  // Write the bytes to the log, then split them into complete lines
  writeSync(logFd, chunk);
  pending += decoder.write(chunk);
  const lines = pending.split('\n');
  pending = lines.pop();

  // Add each complete line to the tail
  for (const line of lines) {
    tail.push(line);

    // Drop the oldest line when the tail is full
    if (tail.length > TAIL_LINES) {
      tail.shift();
    }
  }

}


/********************************************************************
Flush the partial line, then write the tail to stderr and stdout behind
one GUARD: log line naming the file, and close the log. Called on every
exit path that let the child produce output. Stdout carries it too so a
caller that only collects stdout (the fire runner's zero-match check)
still sees the child's last lines.
*********************************************************************/
function replayTail () {

  // Take the bytes the decoder still holds
  pending += decoder.end();

  // Add a last line that has no line break
  if (pending !== '') {
    // Put the line at the end of the tail
    tail.push(pending);

    // Drop the oldest line when the tail is over its limit
    if (tail.length > TAIL_LINES) {
      tail.shift();
    }

    // Clear the partial line, because the tail holds it now
    pending = '';
  }

  // Name the log on both streams before the tail
  const banner = 'GUARD: log ' + logFile + ' (' + tail.length + ' lines)\n';
  writeSync(2, banner);
  writeSync(1, banner);

  // Print each line of the tail on both streams
  for (const line of tail) {
    writeSync(2, line + '\n');
    writeSync(1, line + '\n');
  }

  // Close the log
  try {
    closeSync(logFd);
  } catch {
    // Already closed
  }

}


/********************************************************************
Snapshot the process table and reduce it to the child's tree plus every
pid ever seen under it that is still alive (a reparented descendant).

@param {Number} rootPid - The child's pid

@return {Object} - { order: pids deepest-first with the child last,
  maxPid/maxMemoryMb: the largest process by footprint, maxRssMb: that
  process's resident size, treeMb: the tree's total footprint }
*********************************************************************/
function sampleTree (rootPid) {

  // Read the process table and init its two indexes
  const table = execFileSync('ps', ['-axo', 'pid=,ppid=,rss='], { encoding: 'utf8' });
  const children = new Map();
  const rssKb = new Map();

  // Index each process by its pid and by its parent
  for (const line of table.split('\n')) {
    // Split the line into its fields
    const fields = line.trim().split(/\s+/);

    // Skip a line that is not a full row
    if (fields.length < 3) {
      continue;
    }

    // Read the three numbers of the row
    const pid = Number(fields[0]);
    const ppid = Number(fields[1]);
    const rss = Number(fields[2]);

    // Skip a row that is not numeric
    if (!Number.isFinite(pid) || !Number.isFinite(ppid) || !Number.isFinite(rss)) {
      continue;
    }

    // Record the resident size of the process
    rssKb.set(pid, rss);

    // Open the list of a parent at its first child
    if (!children.has(ppid)) {
      children.set(ppid, []);
    }

    // Add the process under its parent
    children.get(ppid).push(pid);
  }

  // Post-order walk: descendants deepest first, the root last
  const order = [];
  const walk = function (pid) {

    // Visit each child before the process itself
    for (const descendant of children.get(pid) || []) {
      walk(descendant);
    }

    // Add the process after everything below it
    order.push(pid);
  };
  walk(rootPid);

  // A pid once under the root stays watched after a reparent: a detached
  // grandchild that outlives its parent still counts and still dies
  const walked = new Set(order);

  // Remember each pid of this walk
  for (const pid of walked) {
    seen.add(pid);
  }

  // Follow each pid that was ever in the tree
  for (const pid of seen) {
    // Forget a pid that is gone, and keep one that has left the tree
    if (!rssKb.has(pid)) {
      seen.delete(pid);
    } else if (!walked.has(pid)) {
      // Put an orphan first, so it dies before the tree
      order.unshift(pid);
    }
  }

  // Each process counts as the larger of its resident size and its
  // footprint: compressed and swapped pages are memory too
  const residentMb = new Map();

  // Convert the resident size of each process to MB
  for (const pid of order) {
    residentMb.set(pid, (rssKb.get(pid) || 0) / 1024);
  }

  // Merge the two readings of each process
  const memoryMb = mergeMemory(residentMb, getFootprints(order));

  // Init the largest process and the total
  let maxPid = rootPid;
  let maxMemoryMb = 0;
  let treeMemoryMb = 0;

  // Add up the tree and find its largest process
  for (const pid of order) {
    // Add the process to the total
    const memory = memoryMb.get(pid) || 0;
    treeMemoryMb += memory;

    // Keep the process when it is the largest so far
    if (memory > maxMemoryMb) {
      maxMemoryMb = memory;
      maxPid = pid;
    }
  }

  // Return the order and the sizes
  return { order: order, maxPid: maxPid, maxMemoryMb: maxMemoryMb, maxRssMb: residentMb.get(maxPid) || 0, treeMb: treeMemoryMb };

}


/********************************************************************
SIGKILL every pid in the order `sampleTree` returned (deepest first, the
child last), then the child's whole process group - the child was
spawned detached, so anything the pid list missed still dies. Pids and
groups already gone are ignored.

@param {Array}  order   - Pids deepest-first
@param {Number} rootPid - The child's pid, also its process group id
*********************************************************************/
function killTree (order, rootPid) {

  // Kill each process on its own
  for (const pid of order) {
    // Send the signal, and pass over a process that is gone
    try {
      process.kill(pid, 'SIGKILL');
    } catch {
      // Already gone
    }
  }

  // Kill the whole group, for a process the list missed
  try {
    process.kill(-rootPid, 'SIGKILL');
  } catch {
    // Group already gone
  }

}


/********************************************************************
Send a signal to the last known tree; fall back to the child alone when
`ps` is unavailable.

@param {String} signal - Signal name
*********************************************************************/
function signalTree (signal) {

  // Take a fresh list of the tree, or keep the last one
  let order = lastOrder;

  // Read the tree as it is now
  try {
    order = sampleTree(child.pid).order;
  } catch {
    // Keep the previous snapshot
  }

  // Send the signal to each process of the list
  for (const pid of order) {
    // Pass over a process that ended in the meantime
    try {
      process.kill(pid, signal);
    } catch {
      // Already gone
    }
  }

}


/********************************************************************
End the run with the child's own exit code: the GUARD: log line, the
tail, then the documented code.
*********************************************************************/
function finish () {

  // Stop the sampling, print the tail and leave with the child's code
  settled = true;
  clearInterval(timer);
  replayTail();
  process.exit(childSignal ? 1 : (childCode === null ? 1 : childCode));

}


/********************************************************************
Report a kill and finish: one GUARD: line to stderr and the log file,
the tail, then the documented exit code.

@param {String} reason - 'memory', 'pressure' or 'time'
@param {Object} sample - Last sampleTree result
*********************************************************************/
function terminate (reason, sample) {

  // Stop the sampling before the kill, so no second verdict follows
  settled = true;
  clearInterval(timer);
  killTree(sample.order, child.pid);
  const line = 'GUARD: killed ' + reason +
    ' pid=' + sample.maxPid +
    ' mem=' + Math.round(sample.maxMemoryMb) +
    ' rss=' + Math.round(sample.maxRssMb) +
    ' tree=' + Math.round(sample.treeMb) +
    ' after ' + Math.round((Date.now() - started) / 1000) + 's: ' +
    [command].concat(commandArgs).join(' ');
  writeSync(2, line + '\n');

  // Add the kill to the guard's own log
  try {
    mkdirSync(join(REPO_ROOT, '_test', 'test-results'), { recursive: true });
    appendFileSync(LOG_FILE, new Date().toISOString() + ' ' + line + '\n');
  } catch {
    // The log is best-effort; the kill already happened
  }

  // Print the tail and leave with the code of the reason
  replayTail();
  process.exit(reason === 'time' ? 124 : 137);

}


const timer = setInterval(function () {

  // Do nothing after the run has ended
  if (settled) {
    return;
  }

  // Take a sample of the tree
  let sample;

  // Read the tree and its memory
  try {
    sample = sampleTree(child.pid);
  } catch (error) {
    // Warn one time; the wall clock still limits the run
    if (!psWarned) {
      psWarned = true;
      process.stderr.write('GUARD: ps failed (' + error.message + '); memory containment off, the wall clock still applies\n');
    }

    // End the run when the child is gone, because no sample can tell more
    if (childDone) {
      finish();
    }

    // Skip the ceilings without a sample
    return;
  }

  // Keep the order for a signal that comes when a sample fails
  lastOrder = sample.order;

  // The child is gone; the run ends when every pid it ever had is gone
  if (childDone && seen.size === 0) {
    finish();
    return;
  }

  // A ceiling passed, or the system itself out of room, ends the run
  const verdict = getMemoryVerdict(sample, { procMb: procMb, treeMb: treeMb }, isPressureCritical());

  // End the run on a ceiling or on critical pressure
  if (verdict !== null) {
    terminate(verdict, sample);
    return;
  }

  // End the run when its time is over
  if (Date.now() - started > seconds * 1000) {
    terminate('time', sample);
  }

}, sampleMs);

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, function () {
    // Pass the signal to the tree, then leave with a failure
    signalTree(signal);
    process.exit(1);
  });
}

child.on('error', function (error) {
  // Leave with the code of a command that cannot start
  settled = true;
  clearInterval(timer);
  process.stderr.write('guard: cannot spawn ' + command + ': ' + error.message + '\n');
  process.exit(127);
});

// 'close' waits for the piped streams to drain, so the last bytes of a
// dying child still reach the log before the exit decision
child.on('close', function (code, signal) {
  // Do nothing when a kill has ended the run
  if (settled) {
    return;
  }

  // Keep the child's own result for the exit
  childDone = true;
  childCode = code;
  childSignal = signal;

  // A detached descendant can outlive the child; one last sample tells
  // whether the run ends now or keeps watching the orphans until they go
  try {
    sampleTree(child.pid);
  } catch {
    // Watch nothing more when the table cannot be read
    seen.clear();
  }

  // End the run when no process of the tree is left
  if (seen.size === 0) {
    finish();
  }
});

child.stdout.on('data', record);
child.stderr.on('data', record);
