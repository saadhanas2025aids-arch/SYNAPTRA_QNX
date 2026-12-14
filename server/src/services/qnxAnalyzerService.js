/**
 * Host-based QNX 8.0 (QNX Neutrino RTOS) artifact analyzer.
 * Supports:
 *  - slog2info (QNX system logger output)
 *  - pidin (QNX process/thread/memory snapshot)
 *  - .build (QNX mkifs / system image buildfile)
 *  - qcc (QNX 8.0 compiler/linker build output)
 */

export const QNX_SAMPLES = {
  slog2info: {
    label: 'QNX 8.0 QEMU x86_64 - slog2info',
    type: 'slog2info',
    content: `Jan 01 00:00:01.102                 procnto.1               slog*     0  QNX Neutrino 8.0.0 (x86_64)
Jan 01 00:00:01.245                  devb_ahci.4102         slog      2  AHCI controller initialized on PCI 0:31:2
Jan 01 00:00:01.510               io_sock.8196              slog      5  if_wm0: link up 1000Mbps full-duplex
Jan 01 00:00:02.012            synaptra_edge.12292          slog      5  Connected to QNX PPS /pps/synaptra/telemetry
Jan 01 00:00:02.450            synaptra_edge.12292          slog      3  WARN: Vehicle VEH-04 CAN frame latency 18.4ms > 15ms threshold
Jan 01 00:00:03.118                  io_sock.8196           slog      2  ERR: socket timeout reaching upstream collector 10.0.2.2:5050`,
  },
  pidin: {
    label: 'QNX 8.0 QEMU x86_64 - pidin',
    type: 'pidin',
    content: `     pid tid name               prio STATE       Blocked
       1   1 procnto-smp-instr   0f RUNNING
       1   2 procnto-smp-instr  10r RECEIVE     1
    4102   1 sbin/devb-ahci       10r SIGWAITINFO
    8196   1 sbin/io-sock         21r RECEIVE     1
    8196   2 sbin/io-sock         21r CONDVAR     (0x80a4b20)
   12292   1 opt/synaptra_edge    15r REPLY       8196
   12292   2 opt/synaptra_edge    16r NANOSLEEP`,
  },
  buildfile: {
    label: 'QNX 8.0 x86_64 - qnx800-synaptra.build',
    type: 'buildfile',
    content: `[virtual=x86_64,bios] boot = {
    startup-x86 -v
    PATH=/proc/boot:/bin:/sbin:/usr/bin:/usr/sbin
    LD_LIBRARY_PATH=/proc/boot:/lib:/usr/lib:/lib/dll
    procnto-smp-instr -v
}

[+script] startup-script = {
    display_msg "Booting SYNAPTRA QNX 8.0 Target..."
    slogger2 -s 4096
    devb-ahci cam quiet blk auto=partition
    io-sock -d wm
    pps -m /pps
    /opt/synaptra_edge --target=qemu-x86_64
}`,
  },
  qcc: {
    label: 'QNX SDP 8.0 - qcc Build Log',
    type: 'qcc',
    content: `qcc -Vgcc_ntox86_64 -O2 -Wall -Wextra -D_QNX_SOURCE -c src/synaptra_edge.c -o build/synaptra_edge.o
src/synaptra_edge.c:42:13: warning: unused variable 'can_retry' [-Wunused-variable]
qcc -Vgcc_ntox86_64 -o build/synaptra_edge build/synaptra_edge.o -lslog2 -lpps -lsocket`,
  },
};

export function analyzeSlog2(text) {
  const lines = String(text || '').split(/\r?\n/).filter((l) => l.trim());
  const entries = [];
  const severityCounts = { CRITICAL: 0, ERROR: 0, WARN: 0, INFO: 0 };

  for (const line of lines) {
    const match = line.match(/^(\S+\s+\d+\s+[\d:.]+)\s+(\S+)\s+(\S+)\s+(\d+)\s+(.*)$/);
    if (match) {
      const [, timestamp, process, buffer, codeStr, message] = match;
      const code = Number(codeStr);
      let severity = 'INFO';
      if (code <= 1 || /\b(CRIT|FATAL|PANIC)\b/i.test(message)) severity = 'CRITICAL';
      else if (code === 2 || /\b(ERR|ERROR|FAIL|TIMEOUT)\b/i.test(message)) severity = 'ERROR';
      else if (code === 3 || /\b(WARN|WARNING|LATENCY)\b/i.test(message)) severity = 'WARN';
      severityCounts[severity] += 1;
      entries.push({ timestamp, process, buffer, code, severity, message });
    }
  }

  return {
    type: 'slog2info',
    totalLines: lines.length,
    parsedEntries: entries.length,
    severityCounts,
    anomalies: entries.filter((e) => e.severity === 'CRITICAL' || e.severity === 'ERROR' || e.severity === 'WARN'),
    entries: entries.slice(0, 50),
  };
}

export function analyzePidin(text) {
  const lines = String(text || '').split(/\r?\n/).filter((l) => l.trim());
  const threads = [];
  const stateCounts = {};
  const processSet = new Set();

  for (const line of lines) {
    if (/^\s*pid\s+tid/i.test(line)) continue;
    const match = line.trim().match(/^(\d+)\s+(\d+)\s+(\S+)\s+(\S+)\s+(\S+)(?:\s+(.*))?$/);
    if (match) {
      const [, pid, tid, name, prio, state, blockedOn = ''] = match;
      processSet.add(`${pid}:${name}`);
      stateCounts[state] = (stateCounts[state] || 0) + 1;
      threads.push({ pid: Number(pid), tid: Number(tid), name, prio, state, blockedOn: blockedOn.trim() });
    }
  }

  return {
    type: 'pidin',
    uniqueProcesses: processSet.size,
    totalThreads: threads.length,
    stateCounts,
    threads: threads.slice(0, 60),
  };
}

export function analyzeBuildfile(text) {
  const lines = String(text || '').split(/\r?\n/);
  const services = [];
  let targetArch = 'unknown';

  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const archMatch = line.match(/virtual=([^,\]]+)/);
    if (archMatch) targetArch = archMatch[1];
    if (
      !line.startsWith('[') &&
      !line.startsWith('}') &&
      !line.startsWith('PATH=') &&
      !line.startsWith('LD_LIBRARY_PATH=') &&
      !line.startsWith('display_msg')
    ) {
      services.push(line);
    }
  }

  return {
    type: 'buildfile',
    targetArch,
    serviceCount: services.length,
    services: services.slice(0, 50),
  };
}

export function analyzeQcc(text) {
  const lines = String(text || '').split(/\r?\n/).filter((l) => l.trim());
  const warnings = [];
  const errors = [];
  const targets = new Set();
  const libraries = new Set();

  for (const line of lines) {
    const vMatch = line.match(/-V(\S+)/);
    if (vMatch) targets.add(vMatch[1]);
    for (const lib of line.matchAll(/-l([A-Za-z0-9_+-]+)/g)) {
      libraries.add(lib[1]);
    }
    if (/\bwarning:/i.test(line)) warnings.push(line.trim());
    if (/\berror:/i.test(line)) errors.push(line.trim());
  }

  return {
    type: 'qcc',
    targets: [...targets],
    libraries: [...libraries],
    warningCount: warnings.length,
    errorCount: errors.length,
    warnings: warnings.slice(0, 30),
    errors: errors.slice(0, 30),
  };
}

export function analyzeQnxArtifact(type, content) {
  switch (type) {
    case 'slog2info':
      return analyzeSlog2(content);
    case 'pidin':
      return analyzePidin(content);
    case 'buildfile':
      return analyzeBuildfile(content);
    case 'qcc':
      return analyzeQcc(content);
    default:
      throw new Error(`Unsupported QNX artifact type: ${type}`);
  }
}
