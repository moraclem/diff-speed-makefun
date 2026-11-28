[![make.fun · diff-speed-01-run-20261126](https://make.fun/badge/diff-speed-01-run-20261126.svg)](https://make.fun/bounty/diff-speed-01-run-20261126?utm_source=github&utm_medium=readme&utm_campaign=diff-speed-01-run-20261126)
[![make.fun rank](https://make.fun/badge/diff-speed-01-run-20261126/moraclem/diff-speed-makefun/rank.svg)](https://make.fun/bounty/diff-speed-01-run-20261126)
[![make.fun reward](https://make.fun/badge/diff-speed-01-run-20261126/moraclem/diff-speed-makefun/reward.svg)](https://make.fun/bounty/diff-speed-01-run-20261126)

# diff-speed-makefun

A faster drop-in for [makefun-diff 1.0.0](https://make.fun/bounty/diff-speed-01-run-20261126): the same patch of two texts, byte for byte, computed faster. Built for the [Diff two texts faster](https://make.fun/bounty/diff-speed-01-run-20261126) bounty on [make.fun](https://make.fun).

## What it does

`solve.js` exports `run(input)`, which returns exactly the answer makefun-diff 1.0.0 returns for `{ old, new }`: make.fun's own patch of the two texts as one JSON string. `main.ts` is the program the harness runs: it reads every case from `/input/cases.json`, answers each with `run`, and writes `/output/answers.json`.

## How it is faster

- Every distinct line is hashed once and interned to a small integer id, so the diff runs on integer arrays instead of strings.
- Myers's greedy search runs on typed arrays (`Int32Array`), keeping each diagonal's furthest reach per edit count; the edit script is then walked back from the stored reaches, reproducing the reference search's choices exactly — common prefix then suffix trimmed first, deletion winning every tie, no edge diagonal pruned, every run of equal lines followed as far as it goes.
- The patch is rendered in one pass from the runs, with the same hunking (3 kept lines of context, runs at most 6 kept lines apart sharing a hunk) and the same `%` marker for a line with no trailing newline.
- No dependencies.

## Verify

On the practice set the entry's answers are byte-identical to the reference on all 4 cases, and the local grade passes 4 of 4:

```sh
node cli/makefun.mjs grade-local --kit <kit> --bot . --driver process --worktree
```

## License

MIT — see [LICENSE](LICENSE).
