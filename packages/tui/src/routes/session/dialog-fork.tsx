import { createMemo, createSignal, onMount, Show } from "solid-js"
import { useData } from "../../context/data"
import { useRoute } from "../../context/route"
import { useClient } from "../../context/client"
import { Spinner } from "../../component/spinner"
import { DialogSelect, type DialogSelectOption } from "../../ui/dialog-select"
import { DIALOG_LIST_INSET, DialogHeader, DialogLayout, useDialog } from "../../ui/dialog"
import { useToast } from "../../ui/toast"
import { errorMessage } from "../../util/error"
import { usePromptRestore } from "../../prompt/restore"
import { historyEntries } from "./history-entries"

export function DialogFork(props: {
  sessionID: string
  onQuestion?: (messageID: string, callID: string) => void
  messageID?: string
  mode?: "before" | "after"
  onMove?: (messageID?: string) => void
}) {
  const data = useData()
  const dialog = useDialog()
  const client = useClient()
  const route = useRoute()
  const toast = useToast()
  const restorePrompt = usePromptRestore()
  const [pending, setPending] = createSignal(!!props.messageID)

  const fork = async (messageID?: string, mode?: "before" | "after") => {
    setPending(true)
    const message = messageID ? data.session.message.get(props.sessionID, messageID) : undefined
    const resolvedMode = mode ?? (message?.type === "assistant" ? "after" : "before")
    const prompt =
      resolvedMode === "before" && message?.type === "user"
        ? await restorePrompt(message, { allowMissing: false }).catch((error) => {
            toast.show({ message: errorMessage(error), variant: "error", duration: 5000 })
            return null
          })
        : undefined
    if (prompt === null) return dialog.clear()
    const payload = !messageID
      ? { sessionID: props.sessionID }
      : resolvedMode === "after"
        ? { sessionID: props.sessionID, after: messageID }
        : { sessionID: props.sessionID, before: messageID }
    const result = await client.api.session.fork(payload).catch((error) => {
      toast.show({ message: errorMessage(error), variant: "error", duration: 5000 })
      return undefined
    })
    if (!result) return dialog.clear()
    route.navigate({
      sessionID: result.id,
      type: "session",
      prompt: prompt && { ...prompt, agents: prompt.agents ?? [] },
    })
    dialog.clear()
    toast.show({ message: "Forked session", variant: "success", duration: 4000 })
  }

  onMount(() => {
    dialog.setSize("large")
    if (props.messageID) void fork(props.messageID, props.mode)
  })

  const options = createMemo((): DialogSelectOption<string | undefined>[] => [
    {
      title: "Full session",
      value: undefined,
      onSelect: () => fork(),
    },
    ...historyEntries(data.session.message.list(props.sessionID), {
      includeQuestions: !!props.onQuestion,
    }).map((entry): DialogSelectOption<string> => {
      if (entry.kind === "question") {
        return {
          title: entry.title,
          description: entry.description,
          value: entry.value,
          footer: entry.footer,
          onSelect: () => props.onQuestion?.(entry.messageID, entry.callID),
        }
      }
      return {
        title: entry.title,
        description: entry.description,
        value: entry.value,
        footer: entry.footer,
        onSelect: () => fork(entry.messageID, entry.kind === "assistant" ? "after" : "before"),
      }
    }),
  ])

  return (
    <Show
      when={!pending()}
      fallback={
        <DialogLayout inset={DIALOG_LIST_INSET} header={<DialogHeader title="Fork session" />}>
          <Spinner>Forking session…</Spinner>
        </DialogLayout>
      }
    >
      <DialogSelect
        onMove={(option) => props.onMove?.(option.value?.split(":")[0])}
        title="Fork session"
        options={options()}
      />
    </Show>
  )
}
