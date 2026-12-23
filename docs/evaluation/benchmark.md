# Agent benchmark

Does the dataset help an AI agent? The benchmark asks a headless Claude Code the same questions
about a system twice: once with only the system's code, and once with the code and the
DomainMap dataset written from it. It records whether each answer is right, and what the run
cost in turns, time, tokens and money, as Claude Code estimates it. It answers
[issue 147](https://github.com/apostx/domain-map/issues/147) and gives
[issue 148](https://github.com/apostx/domain-map/issues/148) its measurements.

## The system and the questions

The demo dataset has no code behind it, so the benchmark has a system of its own:
`tools/benchmark/systems/wallet/` holds the five repositories that the wallet demo
(`examples/demo/wallet.dataset.yaml`) would have been written from: Kotlin, Go, Python,
TypeScript and Java services, the database migrations, the Kubernetes manifests, the log
shipping configuration, and the demo's contract documents copied into the repositories that own
them. Like the demo, everything in it is invented. Some facts are only in the code, as in a real
system, and the ledger repository keeps an outdated page that still names the broker of 2022.

`tasks.yaml` holds twelve questions of the kinds the issue names: which service writes a table,
who takes part in a flow, the contract of an endpoint, the cause of an error, where the logs of
a service are, where it runs, and what stops when a service is down. The agent ends its reply
with a line `ANSWER: ...`, which is checked without judgment: every expected group must match
one of its terms, and none of the forbidden terms may appear (a reader of the outdated page
answers RabbitMQ, for example). Each task carries a reference answer, and a unit test checks that
it passes.

## Arms

- **code**: the repositories only.
- **dataset**: the repositories and the dataset as the YAML bundle, at
  `domain-map/wallet.dataset.yaml`, with one sentence in the prompt saying what it is.

Otherwise the prompt is the same. Each run gets a fresh workspace in the system's temporary
folder, outside this repository, so that the agent cannot find the dataset or the expected
answers by looking around. Claude Code runs in print mode with only the Read, Grep and Glob
tools, in safe mode (no CLAUDE.md, settings, plugins or MCP servers of the person running it),
without saving the session and with a budget per run. The arms take turns within each task and
round, so that a slower hour hits both alike.

A third and a fourth arm are planned once there is something to hand over: a compact digest of
the dataset, and a command that describes one component, flow or table at a time (see
[sizes](#sizes-of-the-dataset)).

## Running it

The benchmark runs Claude Code, the `claude` command, as it is signed in in the terminal, not the
API: on a Claude plan the runs count toward the plan's usage limits and nothing is charged per
run. To keep it that way, the runs get the environment without `ANTHROPIC_API_KEY` and
`ANTHROPIC_AUTH_TOKEN`; `--api-key` keeps them, for whoever means to run it on an API key. If
three runs in a row give no result, typically because Claude Code is not signed in, the
benchmark stops; run `claude` once in a terminal to sign in. It does not run in the CI. A dry
run starts no agent and shows the workspaces and the prompts:

```sh
node tools/benchmark/run.ts --dry-run
node tools/benchmark/run.ts --model <model> --task postings-writers --repeat 1
node tools/benchmark/run.ts --model <model> --repeat 3
```

`--model` takes what Claude Code's own option takes, an alias or a full name, and has no default, so that every report names the model it measured. `--task` and `--arm` repeat to pick several, `--budget` caps one run at a cost Claude Code
estimates, in US dollars (1 by default), and `--timeout` caps its time in seconds. The results go to
`generated/benchmark/<system>-<time>/`: `runs.jsonl` with one line per run, written as the runs
finish, the full replies in `replies/`, and `report.md`. `--report <folder>` writes the report
again from `runs.jsonl`.

Results on a real system stay with whoever ran them: the replies quote its code and the
report names its services. Only results on the synthetic systems belong here.

## Sizes of the dataset

The same datasets in the shapes they can be handed over in, counted in tokens. The counts come
from the `o200k_base` tokenizer as a stand-in, since Claude's own tokenizer is not available
offline; Claude's counts differ, but the proportions hold roughly. The benchmark records
Claude's real token use. The demos were counted before
[ADR 0024](../adr/0024-demos-from-oecm-examples.md); they hold more contracts and columns since.

| Shape                        | Wallet demo (18 components) | Marketplace (231 components) |
| ---------------------------- | --------------------------: | ---------------------------: |
| YAML source, in parts        |                      19,748 |                            – |
| YAML bundle                  |                      19,661 |                       92,051 |
| JSON bundle, indented        |                      25,824 |                      123,089 |
| JSON bundle, minified        |                      18,308 |                       83,999 |
| LikeC4 export                |                       9,444 |                       40,684 |
| One line per fact, prototype |                      14,283 |                       51,904 |

- The YAML bundle costs 7 to 10 percent more than minified JSON, and indented JSON 40 percent
  more. Contract documents cost about a fifth more inside JSON, where their quotes are escaped,
  than as YAML block text.
- The LikeC4 export is half the size but leaves out contracts and data stores, and merges the
  calls between two components into one relation. It suits questions about structure only.
- In the marketplace, interactions take 41 percent of the tokens, contract documents 24 and
  components 18. An interaction costs about 56 tokens, much of it repeated key names and an ID
  made of its source, name and target.
- A digest with one line per fact, which drops the repeated keys and the derived IDs, saves 22
  to 38 percent (measured with a throwaway prototype, which is not in the repository). It does not change the order of magnitude: at about 360 tokens per component, a
  system of 2,000 components needs about 730,000 tokens as JSON and still about 450,000 as a
  digest.

So the YAML bundle is the shape to hand to an agent today, never the indented JSON. What would
scale is not a smaller file but a smaller answer: a command that prints what the dataset says
about one component, flow, table or operation, with the names beside the IDs, would cost a few
hundred to two thousand tokens per question whatever the size of the system, and spare the agent
from following references. Whether that, or the digest, helps the agent answer better is what
the planned arms will measure.

## Results

### Pilot, 2026-11-07

Five runs to check the harness and the cost, all with the same model and Claude Code 2.1.319, on
two questions. They ran in a Claude Code cloud session with its own sign-in, before the runner
left out API key variables:

| Task             | code                   | dataset                                       |
| ---------------- | ---------------------- | --------------------------------------------- |
| postings-writers | wrong, 3 turns, $0.033 | right twice: 3 turns, $0.042; 4 turns, $0.030 |
| quote-expired    | right, 3 turns, $0.018 | right, 4 turns, $0.032                        |

Claude Code estimated the five runs at $0.156, about 3 cents each; the twelve questions in both
arms, three times each, should come to a few dollars. The wrong answer named the class that writes
the rows instead of its service, so the questions now ask for services or jobs, not components. On a
system this small the code is quick to search, and the dataset did not make the answers cheaper; a
full round and a larger system are needed before drawing conclusions.
