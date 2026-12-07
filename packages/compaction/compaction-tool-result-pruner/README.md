---
description: "Tool-output trimming for deployments composing compaction: choosing size limits or debugging why oversized tool results get shortened."
kind: "package-reference"
---

# @deepseek-ai/dsh-compaction-tool-result-pruner

English | [中文](README.zh.md)

## Summary

`dsh-compaction-tool-result-pruner` keeps oversized tool output from filling the context window. Once a compaction trigger qualifies, it replaces over-budget text with a bounded head, a marker naming how many characters were cut, and a bounded tail; below-pressure conversations remain unchanged. Results the model has already read are trimmed first; one it has not read is cut only as a last resort, and its marker says so. The complete original result remains in the session log for exact replay and inspection. Trimming makes no model call and may relieve enough token pressure to skip summarization.

## Table of Contents

- [Use this package](#use-this-package)
- [Understand the implementation](#understand-the-implementation)
- [Further Exploration](#further-exploration)
- [Model Experience](#model-experience)
- [Known Limitations and Deferred Work](#known-limitations-and-deferred-work)
- [Dev Note](#dev-note)

-----

<a id="use-this-package"></a>
## Use this package

Mount this package next to `dsh-compaction-basic` when tool output regularly dominates the conversation window. Trimming changes what the model sees — shorter results — and gives compaction less history to condense. The shipped `dsh` base profile and the Standard, Lean, PTC, and Cordis Web agent presets mount it with `disabled: true`, so `dsh-compaction-basic` summarizes instead. In the `headless`, `sdk`, and `acp` profiles, a patch row `- id: tool-result-pruner` with `disabled: false` trims again; a Web agent preset keeps its own row, which the [upgrade guide](../../../docs/upgrade-guide/v0.3.1/tool-result-pruner-off-by-default/guide.md) turns back on.

### Smallest working composition

Mount token measurement, this package, and the backend in this order:

```yaml
- name: '@deepseek-ai/dsh-token-meter'
- name: '@deepseek-ai/dsh-compaction-tool-result-pruner'
- name: '@deepseek-ai/dsh-compaction-basic'
```

With these rows, oversized tool results are trimmed automatically as part of condensation. You can verify success by checking that future requests show the trimmed results; the full originals remain in the session log.

### What gets trimmed

Each trimmed tool result keeps the configured head, a marker that names how many characters were cut, and the configured tail. Under pressure, results the model has already read — those before its latest answer — are trimmed first; a result it has not read yet is trimmed only when a summary of older history cannot relieve pressure either, and its marker says the model has not read the cut span and should repeat the call with a narrower range. Overflow recovery trims every over-budget result. Rich content such as images and structured blocks keeps its order and all logged image-offload selections. The replacement keeps the tool call, step, errors, and metadata — only the text content changes. If a replacement cannot be recorded, the run fails and the trims already applied stay in place.

### Setting the size limits

All settings are optional; the defaults trim any result with more than 8,192 text characters to its first 4,096 plus its last 1,024, joined by the marker. The generated [configuration catalog](../../../docs/config-catalog.md#deepseek-aidsh-compaction-tool-result-pruner) is the exhaustive source.

| Field | Default | Meaning |
|---|---|---|
| `thresholdChars` | `8192` | Trim when combined text exceeds this many Unicode code points. |
| `headChars` | `4096` | Leading Unicode code points retained. |
| `tailChars` | `1024` | Trailing Unicode code points retained. |

Character counts are Unicode code points, so slicing never splits an emoji pair, though a multi-character grapheme can still be cut. Text without a surrogate code unit is counted and sliced by code unit, the same result without materializing every code point, and content whose code-unit length is within the threshold is skipped without counting at all. The head plus the longest marker (133 code points) plus the tail must fit within the threshold, so a valid configuration trims every over-budget result without growth or repeated rewriting. An unknown setting rejects the plugin at construction.

### When trimming runs

Trimming only runs when a compaction trigger qualifies: `dsh-compaction-basic` invokes it after pressure or overflow is confirmed, before it selects what to condense. Under pressure it trims read results and remeasures; when the request is still above pressure, `dsh-compaction-basic` summarizes older history first and has unread results trimmed only when no summary can make room, at once when the latest step alone is over the threshold, since a summary keeps that step. Overflow recovery trims both at once. Below pressure nothing is trimmed, and trimming itself makes no model call.

-----

<a id="understand-the-implementation"></a>
## Understand the implementation

<details>
<summary>Implementation internals — click to expand</summary>

This section explains the design decisions behind the pruner; the observable behavior is fully covered in [Use this package](#use-this-package).

### Design philosophy

The pruner is built on three commitments:

- **Deterministic one-pass convergence.** Slicing is by Unicode code point with fixed budgets, so every emitted result has exactly the configured head, marker, and tail in text code points, is no larger than `thresholdChars`, and is strictly smaller than the triggering input.
- **Replay-safe replacement.** The original event remains in the append-only log; the replacement cites it through `sourceEventSeqs`, so replay recovers the exact input that produced the pruned result.
- **The shadow-price protocol.** `compaction/prune` immediately precedes its replacement, pricing the exact replaced range through the injected token meter so pure consumers subtract it without per-node state — the shared protocol documented on the `compaction/prune` event.

### Pruning mechanics

Pruning measures `text` blocks by Unicode code point (non-text blocks cost zero), produces a bounded replacement — or none when content is already within budget — and swaps each over-budget tool result for one newly appended `tool/result` that replaces the original event and cites it through `sourceEventSeqs`, immediately preceded by a `compaction/prune` shadow-price event. A session that rejects a replacement fails the run synchronously; replacements committed earlier in the pass stay durable. Non-text blocks keep their original relative positions, and slicing never splits a UTF-16 surrogate pair. A pass takes a scope: `'read'` selects only results an assistant message follows on the surface, which a request has carried because each request carries the whole surface, and `'all'` selects every over-budget result. A replacement keeps its node's surface position, so it is judged where the original stood. Exact signatures are in [`src/index.ts`](src/index.ts).

### Source map

| File | Role |
|---|---|
| [`src/index.ts`](src/index.ts) | Plugin entry: `ToolResultPruner` service, `pruneSession` / `pruneContent` / `measureContent` |
| [`src/config.ts`](src/config.ts) | `pruneMarker`, defaults, code-point counting, budget validation |
| [`src/types.ts`](src/types.ts) | `ToolResultPruneConfig`, `ResolvedConfig`, `PruneScope`, `PrunedEntry`, `PruneResult` |

</details>

-----

<a id="further-exploration"></a>
## Further Exploration

Read these pages when the package-level contract is not enough; they move from the consuming backend to the shared seam and the pricing service.

- [Compaction basic backend](../compaction-basic/README.md) — the backend that trims oversized tool outputs before condensing.
- [Compaction seam](../compaction/README.md) — the condensation contract this package plugs into.
- [Compaction subsystem reference](../../../docs/subsystems/compaction.md) — the condensation vocabulary, results, and service behavior.
- [Token meter](../../llm/token-meter/README.md) — the measurement service that decides whether trimming relieved pressure.
- [Generated configuration catalog](../../../docs/config-catalog.md#deepseek-aidsh-compaction-tool-result-pruner) — every accepted config field and its source declaration.

-----

<a id="model-experience"></a>
## Model Experience

### Pruned tool result

#### What the model sees

Once a compaction trigger qualifies, future requests see the retained head, a marker, and the retained tail in place of the removed text. For a result the model has read, the marker is `\n\n[... N characters cut from the middle later to save context; the result was complete when you read it ...]\n\n`; for one it has not read, it is `\n\n[... N characters cut from the middle before you read them; repeat the call with a narrower range to see them ...]\n\n`, where `N` is the number of code points cut. Rich blocks keep their order. The model does not see a second copy of the original.

#### Token effect

Each rewritten tool result has at most `thresholdChars` text code points, the marker at most 133 of them. A result the model has not read keeps its full size unless neither trimming read results nor a summary of older history makes room. Pruning itself makes no model call; compaction-basic skips summarization when the remeasured request falls below pressure, otherwise the summarizer reads the pruned surface.

#### KV Cache effect

Replacing an earlier result invalidates reuse from the first changed token. Trimming a result the model has not read changes nothing an earlier request sent, so it invalidates no cached prefix. The pruned prefix is eligible for reuse while its route, envelope, and preceding history remain identical.

## Known Limitations and Deferred Work

<a id="known-limitations-and-deferred-work"></a>


These limits define when trimming is a poor fit or needs special care; they are the current package constraints.

- **Character budgets are not token budgets** — provider token density varies, so `ctx.tokenMeter` remains the authority for deciding whether trimming relieved request pressure.
- **Pruning is syntactic** — it retains the beginning and end without interpreting which middle lines are semantically important.
- **Grapheme clusters can split** — code-point slicing protects surrogate pairs but does not perform locale-aware grapheme segmentation.
- **A cut unread span costs a round trip** — when a result the model has not read must be trimmed, the model sees only its head and tail and has to repeat the call with a narrower range.
- **Each trim makes a server read the conversation again** — trimming a read result rewrites history a server with a prefix cache already holds, from that result on; near the pressure threshold each new large result can bring another trim within a few tool calls, which is why the shipped profiles leave this package off.

<a id="dev-note"></a>
### Dev Note

<details>
<summary>Working context for maintainers — click to expand</summary>

This Dev Note is working context for maintainers and is explicitly non-authoritative; shipped behavior lives in the sections above, the package code, and the linked Agent Notes.

- **Semantic middle selection, undecided** — pruning keeps the head and tail blindly; interpreting which middle lines matter would need a model or structured heuristics, neither of which ships.
- **Token-based budgets, deferred** — budgets are Unicode code points; switching to token-based budgets would require an estimator contract the token meter does not expose.

</details>
