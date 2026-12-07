/**
 * Tool-call argument text kept and resent exactly as the model streamed it.
 *
 * pi-ai parses streamed tool-call arguments and serializes them again when it
 * replays history, which drops the spacing, key layout, and number spellings
 * of the text the server streamed. A server whose chat template renders the
 * argument text as sent then reads different text in each later request. This
 * module keeps the streamed text when it is strict JSON for exactly the parsed
 * arguments and its numbers read alike in every parser, and puts it back into a
 * chat-completions body for each call whose id pi-ai kept.
 *
 * @module dsh-llm-pi-ai/tool-call-text
 */

import type { RequestMessage } from '@deepseek-ai/dsh-llm'

/** The part of a chat-completions body this module reads: each message's tool calls. */
interface ChatCompletionsBody {
  messages: readonly ChatCompletionsMessage[]
}

/** One chat-completions message; only assistant messages carry tool calls. */
interface ChatCompletionsMessage {
  tool_calls?: readonly ChatCompletionsToolCall[]
}

/** One chat-completions tool call; a custom (grammar) tool call has no `function`. */
interface ChatCompletionsToolCall {
  id: string
  function?: { name: string; arguments: string }
}

/**
 * Whether every number in a parsed JSON value means the same to any JSON parser as it did to
 * `JSON.parse`: finite, not negative zero, and a safe integer when it is whole. Text holding another
 * number, such as `-0.0` (which tool validation refuses) or an integer beyond 2^53 (which `JSON.parse`
 * rounds while a server may not), is replaced by its canonical JSON.
 * @param value - a value `JSON.parse` returned.
 * @returns `true` when no number in it can read differently.
 */
function numbersReadAlike(value: unknown): boolean {
  if (typeof value === 'number') {
    return Number.isFinite(value) && !Object.is(value, -0) && (!Number.isInteger(value) || Number.isSafeInteger(value))
  }
  if (Array.isArray(value)) return value.every(numbersReadAlike)
  if (typeof value === 'object' && value !== null) return Object.values(value).every(numbersReadAlike)
  return true
}

/**
 * Canonical JSON of a strict JSON object text whose numbers read alike in every parser.
 * @param text - candidate arguments text.
 * @returns `JSON.stringify` of the parsed object, or `undefined` when the text is not strict JSON for one
 *   object or holds a number another parser could read differently.
 */
function canonicalObjectJson(text: string): string | undefined {
  let value: unknown
  try {
    value = JSON.parse(text)
  } catch {
    // SyntaxError: text that pi-ai had to repair before parsing has no exact form to resend.
    return undefined
  }
  if (typeof value !== 'object' || value === null || Array.isArray(value) || !numbersReadAlike(value)) return undefined
  return JSON.stringify(value)
}

/**
 * The arguments text to store for a finished tool call.
 * @param streamed - the argument deltas the provider streamed, concatenated, if any arrived.
 * @param parsed - the arguments pi-ai parsed from them, possibly after repairing the text.
 * @returns the streamed text when it is strict JSON for exactly `parsed`, otherwise `parsed` as canonical JSON.
 */
export function storedArgumentsText(streamed: string | undefined, parsed: Readonly<Record<string, unknown>>): string {
  const canonical = JSON.stringify(parsed)
  return streamed !== undefined && canonicalObjectJson(streamed) === canonical ? streamed : canonical
}

/**
 * Stored argument texts of the request's earlier tool calls.
 * @param messages - the request history.
 * @returns each call id's texts, in the order its calls appear; ids repeat on some servers.
 */
export function toolCallTexts(messages: readonly RequestMessage[]): Map<string, string[]> {
  const texts = new Map<string, string[]>()
  for (const message of messages) {
    if (message.role !== 'assistant') continue
    for (const block of message.content) {
      if (block.type !== 'tool-call') continue
      const list = texts.get(block.id) ?? []
      list.push(block.arguments)
      texts.set(block.id, list)
    }
  }
  return texts
}

/**
 * Replace each earlier tool call's arguments in a chat-completions body with its stored text, where
 * that text is strict JSON for exactly the arguments pi-ai serialized. Calls sharing an id take the
 * stored texts of that id in order.
 * @param payload - the chat-completions body pi-ai built for an `openai-completions` route.
 * @param texts - stored argument texts from {@link toolCallTexts}.
 * @returns a body with the matching arguments replaced, or `payload` itself when none changed.
 */
export function withStoredToolCallText(payload: unknown, texts: ReadonlyMap<string, readonly string[]>): unknown {
  if (texts.size === 0) return payload
  // pi-ai hands the chat-completions body it built: `messages`, with `tool_calls` on assistant messages.
  const body = payload as ChatCompletionsBody
  const used = new Map<string, number>()
  const messages: ChatCompletionsMessage[] = []
  let changed = false
  for (const message of body.messages) {
    if (message.tool_calls === undefined) {
      messages.push(message)
      continue
    }
    const calls: ChatCompletionsToolCall[] = []
    for (const call of message.tool_calls) {
      const index = used.get(call.id) ?? 0
      used.set(call.id, index + 1)
      const text = texts.get(call.id)?.[index]
      if (call.function === undefined || text === undefined || text === call.function.arguments
        || canonicalObjectJson(text) !== call.function.arguments) {
        calls.push(call)
        continue
      }
      changed = true
      calls.push({ ...call, function: { ...call.function, arguments: text } })
    }
    messages.push({ ...message, tool_calls: calls })
  }
  return changed ? { ...body, messages } : payload
}
