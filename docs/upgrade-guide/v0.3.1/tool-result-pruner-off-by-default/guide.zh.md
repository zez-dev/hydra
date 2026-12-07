---
kind: upgrade-guide
description: "随附的 profile 在上下文窗口填满时不再修剪早先的工具结果：`dsh` 基础 profile 中的 `tool-result-pruner` 行与四个 Web 智能体预设内的同名行现在为 `disabled: true`。"
---
# 上下文窗口填满时不再修剪早先的工具结果

[English](guide.md) | 中文

## 变更

对话越过压缩阈值时，`dsh-compaction-tool-result-pruner` 会在 `dsh-compaction-basic` 生成任何摘要之前，把每个超过 8,192 个字符的早先工具结果截成头部与尾部。每次截断都会改写服务器已缓存的历史，因此带前缀缓存的服务器（例如本地 oMLX 或 vLLM 服务器）会从第一个被截断的结果起重新读取对话；在阈值附近，每隔几次工具调用就会再截断一次。

现在 `dsh` 基础 profile 中的 `tool-result-pruner` 行，以及 Standard、Lean、PTC 与 Cordis 智能体预设内部的同名行，都以 `disabled: true` 挂载。早先的工具结果保持到达时的样子；只有当 `dsh-compaction-basic` 在该阈值处为早先的历史生成摘要，或图片卸载替换服务器拒绝的图片时，早先的历史才会改变。一次摘要只改写一次历史，并为之后的许多请求留出空间；工具结果保持完整大小，因此摘要会比以前来得更早。

受影响的是 `headless`、`sdk` 与 `acp` profile，以及使用上述四个预设的 Web 或桌面会话。Minimal 预设从未修剪。已在基础行上设置 `disabled` 的 profile 补丁，或替换某个预设整个 `config` 的补丁，保留其自身的设置。

## 迁移

采用新行为无需任何操作。若要保留修剪：

1. 在 `headless`、`sdk` 或 `acp` profile 中，把下面这一行加入 `$DSH_HOME/profiles/<profile>/cordis.patch.yml`（未设置 `DSH_HOME` 时为 `~/.dsh`）：

   ```yaml
   - id: tool-result-pruner
     disabled: false
   ```

   在 `web` 中保持该行禁用：`dsh-web-app` 有意关闭它，因为每个智能体预设都挂载自己的副本。
2. 在 Web 智能体预设中，该行位于预设自身的插件列表内，补丁行无法按 id 定位到它。运行 `dsh --profile web --dump-config`，把该预设的行（例如带 `config` 的 `- id: preset-standard`）去掉其 `name` 行后复制到 `$DSH_HOME/profiles/web/cordis.patch.yml`，并把其中 `tool-result-pruner` 行的 `disabled: true` 改为 `disabled: false`。复制的 `config` 会替换该预设的整个插件列表，因此当后续版本修改该预设时，需要重新复制。
3. 用 `dsh --profile <profile> --dump-config` 确认：你修改的 `tool-result-pruner` 行显示 `disabled: false`。
