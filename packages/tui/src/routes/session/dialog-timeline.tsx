import { Question } from "@opencode/schema/question"
import { createMemo, onMount } from "solid-js"
import { useData } from "../../context/data"
import { DialogSelect, type DialogSelectOption } from "../../ui/dialog-select"
import { Locale } from "../../util/locale"
import { DialogMessage } from "./dialog-message"
import { useDialog } from "../../ui/dialog"

export function DialogTimeline(props: {
  sessionID: string
  onQuestion: (messageID: string, callID: string) => void
  onMove: (messageID: string) => void
}) {
  const data = useData()
  const dialog = useDialog()

  onMount(() => {
    dialog.setSize("large")
  })

  const options = createMemo((): DialogSelectOption<string>[] => {
    const messages = data.session.message.list(props.sessionID)
    const result = [] as DialogSelectOption<string>[]
    for (const message of messages) {
      if (message.type === "assistant" && message.time.completed) {
        for (const part of message.content) {
          const prior = part.type === "tool" && Question.answered(part)
          if (part.type !== "tool" || !prior) continue
          result.push({
            title: prior.questions.map((q) => q.question).join(" · "),
            description: prior.answers.map((row) => row.join(", ")).join(" · "),
            value: message.id + ":" + part.id,
            footer: "Question",
            onSelect: () => props.onQuestion(message.id, part.id),
          })
        }
      }
      if (message.type !== "user") continue
      result.push({
        title: message.text.replace(/\n/g, " "),
        value: message.id,
        footer: Locale.time(message.time.created),
        onSelect: (dialog) => {
          dialog.replace(() => <DialogMessage messageID={message.id} sessionID={props.sessionID} />)
        },
      })
    }
    result.reverse()
    return result
  })

  return (
    <DialogSelect
      onMove={(option) => props.onMove(option.value.split(":")[0])}
      title="Timeline"
      searchInTitle
      titlePlaceholder="Search timeline"
      options={options()}
    />
  )
}
