import { Question } from "@opencode/schema/question"
import type { SessionMessageAssistant, SessionMessageInfo } from "@opencode/client"
import { Locale } from "../../util/locale"

export type HistoryEntry =
  | {
      kind: "user"
      messageID: string
      value: string
      title: string
      description?: string
      footer: string
    }
  | {
      kind: "assistant"
      messageID: string
      value: string
      title: string
      description?: string
      footer: string
    }
  | {
      kind: "question"
      messageID: string
      callID: string
      value: string
      title: string
      description?: string
      footer: string
    }

function normalizeLine(text: string) {
  return text.replace(/\s+/g, " ").trim()
}

function toolInputPreview(input: unknown) {
  if (typeof input === "string") return normalizeLine(input)
  if (!input || typeof input !== "object") return ""
  const record = input as Record<string, unknown>
  for (const key of ["filePath", "path", "command", "pattern", "query", "url", "description"]) {
    const val = record[key]
    if (typeof val === "string" && val.trim()) return normalizeLine(val)
  }
  return ""
}

function summarizeAssistant(message: SessionMessageAssistant) {
  const texts = message.content
    .filter((part) => part.type === "text")
    .map((part) => normalizeLine(part.text))
    .filter(Boolean)
  if (texts.length > 0) {
    return {
      title: Locale.truncate(texts[0]!, 96),
      description: texts.length > 1 ? Locale.truncate(texts.slice(1).join(" · "), 96) : undefined,
      hasContent: true,
    }
  }

  const tools = message.content.filter((part) => part.type === "tool")
  const nonQuestionTools = tools.filter((part) => !Question.answered(part))
  if (nonQuestionTools.length > 0) {
    const first = nonQuestionTools[0]!
    const preview = toolInputPreview(first.state.input)
    const headline = preview ? `${first.name}: ${preview}` : `Tool: ${first.name}`
    const extra = nonQuestionTools
      .slice(1)
      .map((t) => t.name)
      .join(", ")
    return {
      title: Locale.truncate(headline, 96),
      description: extra ? Locale.truncate(`Also: ${extra}`, 96) : undefined,
      hasContent: true,
    }
  }

  const reasoning = message.content
    .filter((part) => part.type === "reasoning")
    .map((part) => normalizeLine(part.text))
    .filter(Boolean)
  if (reasoning.length > 0) {
    return {
      title: Locale.truncate(reasoning[0]!, 96),
      description: "Reasoning",
      hasContent: true,
    }
  }

  return {
    title: `${Locale.titlecase(message.agent)} step`,
    description: message.error?.message ? Locale.truncate(message.error.message, 96) : undefined,
    hasContent: tools.length === 0,
  }
}

export function assistantCopyText(message: SessionMessageAssistant) {
  const text = message.content
    .filter((content) => content.type === "text")
    .map((content) => content.text)
    .join("\n")
    .trim()
  if (text) return text
  return summarizeAssistant(message).title
}

export function answeredQuestions(message: SessionMessageInfo) {
  if (message.type !== "assistant") return []
  return message.content.flatMap((part) => {
    const prior = part.type === "tool" && Question.answered(part)
    return part.type === "tool" && prior ? [{ callID: part.id, prior }] : []
  })
}

export function historyEntries(messages: ReadonlyArray<SessionMessageInfo>, opts?: { includeQuestions?: boolean }) {
  const result: HistoryEntry[] = []
  const includeQuestions = opts?.includeQuestions ?? true
  for (const message of messages) {
    if (message.type === "user") {
      const text = normalizeLine(message.text) || "(empty prompt)"
      result.push({
        kind: "user",
        messageID: message.id,
        value: message.id,
        title: Locale.truncate(text, 96),
        footer: `You · ${Locale.time(message.time.created)}`,
      })
      continue
    }

    if (message.type === "assistant") {
      const summary = summarizeAssistant(message)
      if (summary.hasContent) {
        result.push({
          kind: "assistant",
          messageID: message.id,
          value: message.id,
          title: summary.title,
          description: summary.description,
          footer: `${Locale.titlecase(message.agent)} · ${Locale.time(message.time.created)}`,
        })
      }

      if (includeQuestions) {
        for (const item of answeredQuestions(message)) {
          result.push({
            kind: "question",
            messageID: message.id,
            callID: item.callID,
            value: `${message.id}:${item.callID}`,
            title: item.prior.questions.map((q) => q.question).join(" · "),
            description: item.prior.answers.map((row) => row.join(", ")).join(" · "),
            footer: `Question · ${Locale.time(message.time.created)}`,
          })
        }
      }
    }
  }
  result.reverse()
  return result
}

export function nextMessageID(messages: ReadonlyArray<SessionMessageInfo>, messageID: string) {
  const index = messages.findIndex((message) => message.id === messageID)
  if (index === -1) return undefined
  return messages[index + 1]?.id
}
