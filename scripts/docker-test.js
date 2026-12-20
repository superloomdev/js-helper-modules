// Info: Port-safe Docker runner for the tests of the helper modules.
// Usage inside a module's `_test/`:
//   node ../../../../scripts/docker-test.js <base-port> -- [KEY=VALUE ...] <command> [args...]
//
// The runner starts the compose service of the folder as a project named
// `test_` plus five random characters on the first free host port from
// <base-port> upward (at most base+50), runs the command with TEST_PORT,
// TEST_PROJECT, TEST_VOLUMES and the KEY=VALUE pairs in the environment and
// the text `{PORT}` replaced by the chosen port in every argument, and
// stops the service afterwards - also on SIGINT and SIGTERM. The exit code
// is the command's code.
//
// Ownership by run record. The folder `__dev__/docker-volumes/<project>` of
// the repository root holds one file `run.json` for each run: the project,
// the pid, the time, the working folder, the state and the ids of the
// containers and of the networks of the run. The runner writes the record
// before Docker makes anything. It lets Docker make the containers with
// `compose create`, which starts nothing, writes their ids into the
// record, and only then starts them.
//
// Each removal is by a recorded id: `docker rm -fv <id>` and
// `docker network rm <id>`. This is true after the tests, after a failed
// start, after a signal, and for what a dead run left. A run is dead when
// its pid is not alive or its record is older than two hours. The runner
// never removes by a project name, a container name, a folder or an age,
// and it never removes an image. A run that was killed while Docker made
// its containers can leave a container that no record names: no run
// removes it.
//
// A test container has no volume that Docker manages. After `compose up`
// the runner reads the mounts of each container; a mount of type `volume`
// fails the run and names the compose fix.
//
// `node scripts/docker-test.js selftest` checks port picking, {PORT}
// substitution, KEY=VALUE parsing, the project-name format, the orphan
// decision, the pid check and the run record with no Docker and prints
// `SELFTEST: PASS`.
'use strict';

const net = require('node:net');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawnSync } = require('node:child_process');

const BIND_MARKERS = ['port is already allocated', 'address already in use'];
const NAME = /^test_[a-z0-9]{5}$/;
const CHARS = 'abcdefghijklmnopqrstuvwxyz0123456789';
const STALE_MS = 2 * 60 * 60 * 1000;
const RUNS = path.resolve(__dirname, '..', '__dev__', 'docker-volumes');

function tryBind (host, port) {
  return new Promise(function (resolve) {
    const server = net.createServer();
    server.once('error', function () { resolve(false); });
    server.once('listening', function () { server.close(function () { resolve(true); }); });
    server.listen(port, host);
  });
}

// true only when the connect succeeds: a port that answers is busy.
// Refusals and transient errors (EINVAL on a just-released port) mean free -
// the bind checks above already report a listener.
function tryConnect (port) {
  return new Promise(function (resolve) {
    const socket = net.connect({ host: '127.0.0.1', port: port });
    socket.setTimeout(2000, function () { socket.destroy(); resolve(false); });
    socket.once('connect', function () { socket.destroy(); resolve(true); });
    socket.once('error', function () { resolve(false); });
  });
}

// A port is free when this process can bind it on 127.0.0.1 and on 0.0.0.0
// and nothing answers a connect on 127.0.0.1.
async function isFree (port) {
  if (!(await tryBind('127.0.0.1', port))) {
    return false;
  }
  if (!(await tryBind('0.0.0.0', port))) {
    return false;
  }
  return !(await tryConnect(port));
}

async function pickPort (base, is_free) {
  const check = is_free || isFree;
  for (let port = base; port <= base + 50; port += 1) {
    if (await check(port)) {
      return port;
    }
  }
  return null;
}

// Split the arguments after `--` into leading KEY=VALUE pairs and the rest.
function parseArgs (args) {
  const env = {};
  let i = 0;
  while (i < args.length && /^[A-Za-z_][A-Za-z0-9_]*=/.test(args[i])) {
    const cut = args[i].indexOf('=');
    env[args[i].slice(0, cut)] = args[i].slice(cut + 1);
    i += 1;
  }
  return { env: env, command: args.slice(i) };
}

function substitute (args, port) {
  return args.map(function (arg) { return arg.split('{PORT}').join(String(port)); });
}

function makeName () {
  let name = 'test_';
  for (let i = 0; i < 5; i += 1) {
    name += CHARS[crypto.randomInt(CHARS.length)];
  }
  return name;
}

function docker (args) {
  return spawnSync('docker', args, { encoding: 'utf8' });
}

function idLines (text) {
  return (text || '').split('\n').map(function (l) { return l.trim(); }).filter(Boolean);
}

// The ids that Docker has now for a compose project. A read, never a removal.
function projectContainers (project) {
  const ps = docker(['ps', '-aq', '--no-trunc', '--filter', 'label=com.docker.compose.project=' + project]);
  return ps.status === 0 ? idLines(ps.stdout) : [];
}

function projectNetworks (project) {
  const ls = docker(['network', 'ls', '-q', '--no-trunc', '--filter', 'label=com.docker.compose.project=' + project]);
  return ls.status === 0 ? idLines(ls.stdout) : [];
}

// true when Docker has no container and no network of this project name.
function unusedInDocker (project) {
  return projectContainers(project).length === 0 && projectNetworks(project).length === 0;
}

// Mint a project name that is new: its run folder does not exist, and
// Docker has nothing with this project name. Then each id that Docker
// reports for the name after `compose create` is of this run.
function mintProject (runs_dir, is_unused) {
  const unused = is_unused || unusedInDocker;
  for (;;) {
    const name = makeName();
    try {
      fs.mkdirSync(path.join(runs_dir, name));
    } catch (error) {
      if (error.code !== 'EEXIST') {
        throw error;
      }
      continue;
    }
    if (unused(name)) {
      return name;
    }
    fs.rmdirSync(path.join(runs_dir, name));
  }
}

// Write run.json through a temp file in the same folder, then rename.
function writeRecord (folder, record) {
  const tmp = path.join(folder, 'run.json.tmp');
  fs.writeFileSync(tmp, JSON.stringify(record));
  fs.renameSync(tmp, path.join(folder, 'run.json'));
}

function readRecord (folder) {
  try {
    return JSON.parse(fs.readFileSync(path.join(folder, 'run.json'), 'utf8'));
  } catch (error) {
    return null;
  }
}

// A record is an orphan when its pid is not alive or its run is older than
// two hours. The record of the running process is never an orphan.
function isOrphan (record, now_ms, alive) {
  if (record.pid === process.pid) {
    return false;
  }
  return !alive || now_ms - record.started_ms > STALE_MS;
}

function pidAlive (pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error.code === 'EPERM';
  }
}

function compose (args, cwd, env, project) {
  return spawnSync('docker', ['compose', '-p', project].concat(args), { cwd: cwd, env: env, encoding: 'utf8' });
}

// The recorded ids that Docker still has and that still carry the project
// of the record. `kind` is `container` or `network`.
function recordedIds (record, kind) {
  const ids = kind === 'network' ? record.networks : record.containers;
  const label = kind === 'network'
    ? '{{index .Labels "com.docker.compose.project"}}'
    : '{{index .Config.Labels "com.docker.compose.project"}}';
  const kept = [];
  for (const id of ids || []) {
    if (!/^[0-9a-f]{64}$/.test(id)) {
      continue;
    }
    const looked = docker([kind, 'inspect', '--format', label, id]);
    if (looked.status === 0 && looked.stdout.trim() === record.project) {
      kept.push(id);
    }
  }
  return kept;
}

// Remove the containers and the networks that the record names, by id.
// This is the only place where the runner removes something in Docker.
function removeRecorded (record) {
  const containers = recordedIds(record, 'container');
  if (containers.length) {
    docker(['rm', '-fv'].concat(containers));
  }
  const networks = recordedIds(record, 'network');
  if (networks.length) {
    docker(['network', 'rm'].concat(networks));
  }
}

// Remove what each dead run left: the containers and the networks that its
// record names, then the folder of the record. A folder without a readable
// record is removed only when it is older than two hours, with no Docker
// action. A failure of cleanup never fails the run.
function removeOrphans () {
  let entries = [];
  try {
    entries = fs.readdirSync(RUNS, { withFileTypes: true });
  } catch (error) {
    return;
  }
  const now = Date.now();
  for (const entry of entries) {
    if (!entry.isDirectory() || !NAME.test(entry.name)) {
      continue;
    }
    const folder = path.join(RUNS, entry.name);
    try {
      const record = readRecord(folder);
      if (record === null) {
        const stat = fs.statSync(folder);
        if (now - stat.mtimeMs > STALE_MS) {
          fs.rmSync(folder, { recursive: true, force: true });
        }
      } else if (isOrphan(record, now, pidAlive(record.pid))) {
        removeRecorded(record);
        fs.rmSync(folder, { recursive: true, force: true });
      }
    } catch (error) {
      // cleanup never fails the run
    }
  }
}

function all_pass (results) {
  return results.every(function (r) { return r === true; });
}

function selftest () {
  const server = net.createServer();
  server.listen(0, '127.0.0.1', async function () {
    const occupied = server.address().port;
    const found = await pickPort(occupied);
    const results = [found > occupied, !(await isFree(occupied))];
    server.close();
    const parsed = parseArgs(['A=1', 'B={PORT}', 'node', '--test', 'x.js']);
    results.push(parsed.env.A === '1' && parsed.env.B === '{PORT}' &&
      parsed.command.length === 3 && parsed.command[0] === 'node');
    const with_env = parseArgs(['node', '--test']);
    results.push(Object.keys(with_env.env).length === 0 && with_env.command.length === 2);
    const sub = substitute(['P={PORT}', 'x:{PORT}/y'], 1234);
    results.push(sub[0] === 'P=1234' && sub[1] === 'x:1234/y');
    for (let i = 0; i < 20; i += 1) {
      results.push(NAME.test(makeName()));
    }
    // Minting skips an existing folder.
    const runs_tmp = fs.mkdtempSync(path.join(fs.realpathSync('/tmp'), '/dt-mint-'));
    fs.mkdirSync(path.join(runs_tmp, 'test_ab1cd'));
    let minted = mintProject(runs_tmp, function () { return true; });
    results.push(NAME.test(minted) && minted !== 'test_ab1cd' &&
      fs.existsSync(path.join(runs_tmp, minted)));
    // Minting skips a name that Docker has: the folder of that name does not stay.
    let asked = 0;
    minted = mintProject(runs_tmp, function () { asked += 1; return asked > 1; });
    results.push(asked === 2 && fs.readdirSync(runs_tmp).length === 3);
    fs.rmSync(runs_tmp, { recursive: true, force: true });
    // The orphan decision.
    const now = Date.now();
    const dead = 999999999;
    results.push(isOrphan({ pid: dead, started_ms: now }, now, false));
    results.push(!isOrphan({ pid: 12345, started_ms: now - STALE_MS + 1 }, now, true));
    results.push(isOrphan({ pid: 12345, started_ms: now - STALE_MS - 1 }, now, true));
    results.push(!isOrphan({ pid: process.pid, started_ms: now - STALE_MS - 1 }, now, false));
    // The pid check.
    results.push(pidAlive(process.pid) === true);
    results.push(pidAlive(dead) === false);
    // The run record: write, rewrite and read in a temp folder.
    const rec_tmp = fs.mkdtempSync(path.join(fs.realpathSync('/tmp'), '/dt-rec-'));
    writeRecord(rec_tmp, { project: 'test_ab1cd', pid: 1, started_ms: 1, dir: '/x/_test', state: 'starting', containers: [] });
    results.push(readRecord(rec_tmp).state === 'starting');
    writeRecord(rec_tmp, { project: 'test_ab1cd', pid: 1, started_ms: 1, dir: '/x/_test', state: 'up', containers: ['a'.repeat(64)] });
    const back = readRecord(rec_tmp);
    results.push(back.state === 'up' && back.containers.length === 1 && back.containers[0].length === 64 &&
      !fs.existsSync(path.join(rec_tmp, 'run.json.tmp')));
    fs.rmSync(rec_tmp, { recursive: true, force: true });
    console.log(all_pass(results) ? 'SELFTEST: PASS' : 'SELFTEST: FAIL ' + JSON.stringify(results));
    process.exit(all_pass(results) ? 0 : 1);
  });
}

async function main () {
  const base = parseInt(process.argv[2], 10);
  const sep = process.argv.indexOf('--');
  if (!base || sep !== 3) {
    console.error('usage: docker-test.js <base-port> -- [KEY=VALUE ...] <command> [args...]');
    process.exit(2);
  }
  if (process.argv.slice(sep + 1).length === 0) {
    console.error('docker-test.js: no command after --');
    process.exit(2);
  }
  const cwd = process.cwd();
  fs.mkdirSync(RUNS, { recursive: true });
  removeOrphans();
  const project = mintProject(RUNS);
  const folder = path.join(RUNS, project);
  const record = { project: project, pid: process.pid, started_ms: Date.now(), dir: cwd, state: 'starting', containers: [], networks: [] };
  writeRecord(folder, record);

  // Each end of the run comes here: remove what the record names, by id.
  let finished = false;
  function cleanup (code) {
    if (finished) {
      return;
    }
    finished = true;
    removeRecorded(record);
    fs.rmSync(folder, { recursive: true, force: true });
    process.exit(code);
  }
  process.on('SIGINT', function () { cleanup(130); });
  process.on('SIGTERM', function () { cleanup(143); });

  // Write into the record each id that Docker has for the project now.
  function recordIds (state) {
    for (const id of projectContainers(project)) {
      if (record.containers.indexOf(id) === -1) {
        record.containers.push(id);
      }
    }
    for (const id of projectNetworks(project)) {
      if (record.networks.indexOf(id) === -1) {
        record.networks.push(id);
      }
    }
    record.state = state;
    writeRecord(folder, record);
  }

  let port = null;
  let up_env = null;
  for (let candidate = base; candidate <= base + 50; candidate += 1) {
    if (!(await isFree(candidate))) {
      continue;
    }
    up_env = Object.assign({}, process.env, { TEST_PORT: String(candidate), TEST_VOLUMES: folder });

    // Docker makes the containers and the network, and starts nothing.
    // Their ids go into the record before a container runs.
    const made = compose(['create'], cwd, up_env, project);
    recordIds('created');
    if (made.status !== 0) {
      process.stdout.write((made.stdout || '') + (made.stderr || ''));
      cleanup(1);
    }

    const up = compose(['up', '-d', '--wait'], cwd, up_env, project);
    recordIds('up');
    if (up.status === 0) {
      port = candidate;
      break;
    }
    const output = (up.stdout || '') + (up.stderr || '');
    if (!BIND_MARKERS.some(function (m) { return output.indexOf(m) !== -1; })) {
      process.stdout.write(output);
      cleanup(1);
    }

    // Another process took the port. Remove what this try made, by id,
    // and try the next port.
    removeRecorded(record);
    record.containers = [];
    record.networks = [];
    record.state = 'starting';
    writeRecord(folder, record);
  }
  if (port === null) {
    console.error('docker-test.js: no free port from ' + base + ' to ' + (base + 50));
    cleanup(1);
  }

  // A mount that Docker manages means data outlives the run. Fail and name
  // the compose fix.
  for (const id of record.containers) {
    const mounts = docker(['inspect', '--format', '{{range .Mounts}}{{.Type}} {{.Destination}}{{"\\n"}}{{end}}', id]);
    for (const line of (mounts.stdout || '').split('\n')) {
      const parts = line.trim().split(' ');
      if (parts[0] === 'volume') {
        console.error('docker-test.js: the container has a volume that Docker manages at ' + parts[1] +
          '. Add a tmpfs line for it to docker-compose.yml');
        cleanup(1);
      }
    }
  }

  console.log('DOCKER-TEST: project ' + project + ' port ' + port + ' (base ' + base + ')');
  const parsed = parseArgs(substitute(process.argv.slice(sep + 1), port));
  const run_env = Object.assign({}, process.env, { TEST_PORT: String(port), TEST_PROJECT: project, TEST_VOLUMES: folder }, parsed.env);
  const result = spawnSync(parsed.command[0], parsed.command.slice(1), { cwd: cwd, env: run_env, stdio: 'inherit' });
  cleanup(result.status === null ? 1 : result.status);
}

if (process.argv[2] === 'selftest') {
  selftest();
} else {
  main();
}
