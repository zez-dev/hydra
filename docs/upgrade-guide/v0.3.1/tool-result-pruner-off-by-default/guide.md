---
kind: upgrade-guide
description: "The shipped profiles no longer trim earlier tool results when the context window fills: the `tool-result-pruner` row of the `dsh` base and the rows inside four Web agent presets are now `disabled: true`."
---
# Earlier tool results are no longer trimmed when the context window fills

English | [中文](guide.zh.md)

## Change

When a conversation passed the compaction threshold, `dsh-compaction-tool-result-pruner` cut each earlier tool result over 8,192 characters to its head and tail before `dsh-compaction-basic` summarized anything. Each cut rewrote history a server had already cached, so a server with a prefix cache, such as a local oMLX or vLLM server, read the conversation again from the first cut result, and near the threshold another cut followed every few tool calls.

Now the `tool-result-pruner` row of the `dsh` base and the one inside the Standard, Lean, PTC, and Cordis agent presets are mounted with `disabled: true`. Earlier tool results stay as they arrived; earlier history changes only when `dsh-compaction-basic` summarizes it at that threshold, or when image offload replaces images a server refused. A summary rewrites history once and leaves room for many more requests; tool results keep their full size, so summaries come sooner than before.

Affected: the `headless`, `sdk`, and `acp` profiles, and Web or desktop sessions on the four presets above. The Minimal preset never trimmed. A profile patch that already sets `disabled` on the base row, or that replaces a preset's whole `config`, keeps what it sets.

## Migration

No step is needed to take the new behavior. To keep trimming:

1. In the `headless`, `sdk`, or `acp` profile, add this row to `$DSH_HOME/profiles/<profile>/cordis.patch.yml` (`~/.dsh` when `DSH_HOME` is unset):

   ```yaml
   - id: tool-result-pruner
     disabled: false
   ```

   In `web`, leave that row disabled: `dsh-web-app` turns it off on purpose, because each agent preset mounts its own copy.
2. In a Web agent preset, the row sits inside the preset's own plugin list, which a patch row cannot reach by id. Run `dsh --profile web --dump-config`, copy the preset's row, such as `- id: preset-standard` with its `config`, into `$DSH_HOME/profiles/web/cordis.patch.yml` without its `name` line, and change `disabled: true` to `disabled: false` on the `tool-result-pruner` row inside it. The copied `config` replaces the preset's whole plugin list, so copy it again when a later release changes the preset.
3. Confirm with `dsh --profile <profile> --dump-config`: the `tool-result-pruner` row you changed shows `disabled: false`.
