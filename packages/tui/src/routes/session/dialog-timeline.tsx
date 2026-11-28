import { historyEntries } from "./history-entries"
import { createMemo, onCleanup, onMount } from "solid-js"
import { useData } from "../../context/data"
import { DialogSelect, type DialogSelectOption } from "../../ui/dialog-select"
import { Locale } from "../../util/locale"
import { DialogMessage } from "./dialog-message"
import { useToast } from "../../ui/toast"
import { useDialog } from "../../ui/dialog"

export function DialogTimeline(props: {
  sessionID: string
  onQuestion: (messageID: string, callID: string) => void
  onMove: (messageID: string) => void
}) {
  const data = useData()
  const toast = useToast()
  const dialog = useDialog()

  onMount(() => {
    dialog.setSize("large")
    const controller = new AbortController()
    onCleanup(() => controller.abort())
    void data.session.message.loadMore(props.sessionID, { all: true, signal: controller.signal }).catch((error) => {
      if (!controller.signal.aborted) toast.error(error)
    })
  })

  const options = createMemo((): DialogSelectOption<string>[] => {
    const messages = data.session.message.list(props.sessionID)
    const result = [] as DialogSelectOption<string>[]
    for (const message of messages) {
      for (const entry of historyEntries(message)) {
        result.push({
          title: entry.title.replace(/\s+/g, " ").slice(0, 240),
          description: entry.detail,
          value: entry.callID ? message.id + ":" + entry.callID : message.id,
          footer: message.type === "user" ? Locale.time(message.time.created) : entry.kind,
          onSelect: (dialog) => {
            if (entry.question && entry.callID) return props.onQuestion(message.id, entry.callID)
            dialog.replace(() => <DialogMessage messageID={message.id} sessionID={props.sessionID} />)
          },
        })
      }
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
