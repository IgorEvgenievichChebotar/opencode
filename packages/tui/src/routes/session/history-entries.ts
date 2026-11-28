import type { SessionMessageInfo } from "@opencode/client"
import { Question } from "@opencode/schema/question"

type Entry = { title: string; kind: string; detail?: string; callID?: string; question?: boolean }

export function historyEntries(message: SessionMessageInfo): Entry[] {
  if (message.type === "assistant") {
    const entries: Entry[] = []
    const tools = message.content.filter((part) => part.type === "tool")
    const text = message.content
      .flatMap((part) => (part.type === "text" ? [part.text] : []))
      .join(" ")
      .trim()
    if (text) entries.push({ title: text, kind: "Assistant" })
    for (const part of tools) {
      const answered = message.time.completed && Question.answered(part)
      if (answered) {
        entries.push({
          title: answered.questions.map((q) => q.question).join(" · "),
          detail: answered.answers.map((a) => a.join(", ")).join(" · "),
          callID: part.id,
          kind: "Question",
          question: true,
        })
      } else {
        const input = part.state.input
        const arg = typeof input === "string" ? input : Object.values(input).find((value) => typeof value === "string")
        entries.push({
          title: arg ? part.name + " " + arg : part.name,
          kind: "Tool",
          callID: part.id,
          detail:
            tools.length > 1 ? "Before this assistant step (" + tools.length + " tool calls)" : "Before this tool step",
        })
      }
    }
    return entries.length ? entries : [{ title: "Assistant step", kind: "Assistant" }]
  }
  const title = "text" in message ? message.text : message.type === "shell" ? message.command : message.type
  return [{ title: title || message.type, kind: message.type }]
}
