// Fast drop-in for makefun-diff 1.0.0: the same patch of { old, new }, computed the
// same way, but on interned integer line ids with typed arrays instead of on
// strings and linked-list paths.
//
// The rule, restated from the task spec: a text is cut after every "\n" (a "\r"
// is part of its line) and a last line with no "\n" is a line too; two lines are
// equal only when the same code units. The edit script keeps the common prefix,
// then the common suffix of what is left; between them Myers's greedy search
// runs from the first lines, keeping on each diagonal the path furthest into the
// old text, the deletion winning when deletion and insertion reach the same
// point, never moving past either text's end, pruning no edge diagonal, and
// following every run of equal lines as far as it goes; the first path to reach
// both ends is the script. The patch is the header line, then hunks of at most
// 3 kept lines of context around each change run, runs at most 6 kept lines
// apart sharing a hunk, deletions before insertions in a run, a line with no
// trailing newline written with one and followed by a "%" line.

const KEEP = 0;
const DELETE = 1;
const INSERT = 2;

/** Cut a text into lines and intern each distinct line to a small integer id. */
function tokenize(text, idsByLine, lines, ids) {
  let start = 0;
  for (;;) {
    const nl = text.indexOf('\n', start);
    if (nl === -1) break;
    const line = text.slice(start, nl + 1);
    lines.push(line);
    let id = idsByLine.get(line);
    if (id === undefined) {
      id = idsByLine.size;
      idsByLine.set(line, id);
    }
    ids.push(id);
    start = nl + 1;
  }
  if (start < text.length) {
    const line = text.slice(start);
    lines.push(line);
    let id = idsByLine.get(line);
    if (id === undefined) {
      id = idsByLine.size;
      idsByLine.set(line, id);
    }
    ids.push(id);
  }
}

/**
 * The edit runs of the middle slices a[0..N) into b[0..M), as [{ kind, count }]
 * in order. Runs the greedy search forward, keeping every diagonal's furthest
 * reach per edit count so the script can be walked back exactly. Each V array
 * stores the furthest x plus one, so 0 marks an unreachable diagonal and a
 * fresh typed array needs no filling.
 */
function editRuns(a, b, N, M) {
  // d = 0: the snake from (0, 0). The caller trimmed prefix/suffix, so this is
  // empty unless one side is empty; it is kept general anyway.
  let x0 = 0;
  while (x0 < N && x0 < M && a[x0] === b[x0]) x0++;
  const v0 = new Int32Array(1);
  v0[0] = x0 + 1;
  const Vs = [v0];
  if (x0 >= N && x0 >= M) return [];

  let D = -1;
  let kFinal = 0;
  const maxD = N + M;
  for (let d = 1; d <= maxD; d++) {
    const vPrev = Vs[d - 1];
    const v = new Int32Array(2 * d + 1);
    for (let k = -d, idx = 0; k <= d; k += 2, idx += 2) {
      // Deletion candidate: one old line past the (d-1)-reach on diagonal
      // k-1, stored as that reach plus one. Insertion candidate: the
      // (d-1)-reach on diagonal k+1, same old position, one new line
      // further. A move past either text's end is no candidate; the deletion
      // wins when both reach the same point.
      let xDel = -1;
      let xIns = -1;
      if (k > -d) {
        const s = vPrev[idx - 2];
        if (s !== 0 && s <= N) xDel = s;
      }
      if (k < d) {
        const s = vPrev[idx];
        if (s !== 0 && s - 1 - k <= M) xIns = s - 1;
      }
      if (xDel === -1 && xIns === -1) continue;
      let x = xDel >= xIns ? xDel : xIns;
      let y = x - k;
      while (x < N && y < M && a[x] === b[y]) {
        x++;
        y++;
      }
      v[idx] = x + 1;
      if (x >= N && y >= M) {
        D = d;
        kFinal = k;
        break;
      }
    }
    Vs.push(v);
    if (D !== -1) break;
  }
  if (D === -1) throw new Error('diff: the search ended without reaching both ends');

  // Walk the script back from (N, M). At each edit count the forward step is
  // recomputed from the stored reaches, so the walk takes exactly the path the
  // search stored: deletion when it reached at least as far as the insertion.
  const rev = [];
  const pushRev = (kind) => {
    const last = rev[rev.length - 1];
    if (last !== undefined && last.kind === kind) last.count++;
    else rev.push({ kind, count: 1 });
  };
  let x = N;
  let k = kFinal;
  for (let d = D; d >= 1; d--) {
    const vPrev = Vs[d - 1];
    let xDel = -1;
    let xIns = -1;
    let sDel = 0;
    let sIns = 0;
    if (k > -d) {
      sDel = vPrev[k + d - 2];
      if (sDel !== 0 && sDel <= N) xDel = sDel;
    }
    if (k < d) {
      sIns = vPrev[k + d];
      if (sIns !== 0 && sIns - 1 - k <= M) xIns = sIns - 1;
    }
    let prevX;
    let kind;
    let xEdit;
    if (xDel !== -1 && (xIns === -1 || xDel >= xIns)) {
      kind = DELETE;
      xEdit = xDel;
      prevX = sDel - 1;
      k = k - 1;
    } else {
      kind = INSERT;
      xEdit = xIns;
      prevX = sIns - 1;
      k = k + 1;
    }
    const keep = x - xEdit;
    for (let i = 0; i < keep; i++) pushRev(KEEP);
    pushRev(kind);
    x = prevX;
  }
  for (let i = 0; i < x; i++) pushRev(KEEP);
  rev.reverse();
  return rev;
}

/** A line as the patch writes it: op, the line, a newline, and "%" on a line of its own when it had none. */
function written(op, line) {
  return line.endsWith('\n') ? op + line : op + line + '\n%\n';
}

/** makefun-diff 1.0.0's answer for one case's input: the patch of { old, new }. */
export function run(input) {
  if (input === null || typeof input !== 'object' || typeof input.old !== 'string' || typeof input.new !== 'string') {
    throw new TypeError('diff: the input is { old, new }, two strings');
  }
  const idsByLine = new Map();
  const oldLines = [];
  const newLines = [];
  const oldIds = [];
  const newIds = [];
  tokenize(input.old, idsByLine, oldLines, oldIds);
  tokenize(input.new, idsByLine, newLines, newIds);
  const a = Int32Array.from(oldIds);
  const b = Int32Array.from(newIds);
  const n = a.length;
  const m = b.length;

  // The common prefix, then the common suffix of what is left.
  let prefix = 0;
  while (prefix < n && prefix < m && a[prefix] === b[prefix]) prefix++;
  let suffix = 0;
  while (suffix < n - prefix && suffix < m - prefix && a[n - 1 - suffix] === b[m - 1 - suffix]) suffix++;

  const runs = [];
  if (prefix > 0) runs.push({ kind: KEEP, count: prefix });
  const N = n - prefix - suffix;
  const M = m - prefix - suffix;
  if (N !== 0 || M !== 0) {
    runs.push(...editRuns(a.subarray(prefix, n - suffix), b.subarray(prefix, m - suffix), N, M));
  }
  if (suffix > 0) runs.push({ kind: KEEP, count: suffix });

  // The change runs: each a stretch of deletions and insertions between two kept lines, at old line o and new line p.
  const changes = [];
  let o = 0;
  let p = 0;
  let deleted = 0;
  let inserted = 0;
  for (const r of runs) {
    if (r.kind === KEEP) {
      o += r.count;
      p += r.count;
      continue;
    }
    let c = changes[changes.length - 1];
    if (c === undefined || c.o + c.dels !== o || c.p + c.ins !== p) {
      c = { o, p, dels: 0, ins: 0 };
      changes.push(c);
    }
    if (r.kind === DELETE) {
      c.dels += r.count;
      o += r.count;
      deleted += r.count;
    } else {
      c.ins += r.count;
      p += r.count;
      inserted += r.count;
    }
  }

  // The hunks: change runs at most 2 * 3 kept lines apart share one.
  const hunks = [];
  for (const c of changes) {
    const h = hunks[hunks.length - 1];
    const prev = h !== undefined ? h[h.length - 1] : undefined;
    if (prev !== undefined && c.o - (prev.o + prev.dels) <= 2 * 3) h.push(c);
    else hunks.push([c]);
  }

  const out = [`makefun-diff/1 old=${n} new=${m} hunks=${hunks.length} deleted=${deleted} inserted=${inserted}\n`];
  for (const h of hunks) {
    const first = h[0];
    const last = h[h.length - 1];
    const oldStart = Math.max(0, first.o - 3);
    const newStart = first.p - (first.o - oldStart);
    const after = Math.min(3, n - (last.o + last.dels));
    const oldEnd = last.o + last.dels + after;
    const newEnd = last.p + last.ins + after;
    out.push(`@ ${oldStart + 1} ${oldEnd - oldStart} ${newStart + 1} ${newEnd - newStart}\n`);
    let at = oldStart;
    for (const c of h) {
      for (; at < c.o; at++) out.push(written('=', oldLines[at]));
      for (let i = 0; i < c.dels; i++) out.push(written('-', oldLines[c.o + i]));
      for (let i = 0; i < c.ins; i++) out.push(written('+', newLines[c.p + i]));
      at = c.o + c.dels;
    }
    for (; at < oldEnd; at++) out.push(written('=', oldLines[at]));
  }
  return out.join('');
}
