import { createMemo, onMount } from "solid-js"
import { useData } from "../../context/data"
import { DialogSelect, type DialogSelectOption } from "../../ui/dialog-select"
import { DialogMessage } from "./dialog-message"
import { useDialog } from "../../ui/dialog"
import { historyEntries } from "./history-entries"

export function DialogTimeline(props: {
  sessionID: string
  onQuestion: (messageID: string, callID: string, mode?: "fork" | "revert") => void
  onMove: (messageID: string) => void
}) {
  const data = useData()
  const dialog = useDialog()

  onMount(() => {
    dialog.setSize("large")
  })

  const options = createMemo((): DialogSelectOption<string>[] => {
    return historyEntries(data.session.message.list(props.sessionID)).map((entry): DialogSelectOption<string> => {
      if (entry.kind === "question") {
        return {
          title: entry.title,
          description: entry.description,
          value: entry.value,
          footer: entry.footer,
          onSelect: () => props.onQuestion(entry.messageID, entry.callID),
        }
      }
      return {
        title: entry.title,
        description: entry.description,
        value: entry.value,
        footer: entry.footer,
        onSelect: (d) => {
          d.replace(() => (
            <DialogMessage
              messageID={entry.messageID}
              sessionID={props.sessionID}
              onQuestion={props.onQuestion}
              onMove={props.onMove}
            />
          ))
        },
      }
    })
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
