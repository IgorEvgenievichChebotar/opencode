import { historyEntries } from "./history-entries"
import { createMemo, createSignal, onCleanup, onMount, Show } from "solid-js"
import { useData } from "../../context/data"
import { useRoute } from "../../context/route"
import { useClient } from "../../context/client"
import { Spinner } from "../../component/spinner"
import { DialogSelect, type DialogSelectOption } from "../../ui/dialog-select"
import { DIALOG_LIST_INSET, DialogHeader, DialogLayout, useDialog } from "../../ui/dialog"
import { useToast } from "../../ui/toast"
import { errorMessage } from "../../util/error"
import { Locale } from "../../util/locale"
import { usePromptRestore } from "../../prompt/restore"

export function DialogFork(props: {
  sessionID: string
  onQuestion?: (messageID: string, callID: string) => void
  messageID?: string
  onMove?: (messageID?: string) => void
}) {
  const data = useData()
  const dialog = useDialog()
  const client = useClient()
  const route = useRoute()
  const toast = useToast()
  const restorePrompt = usePromptRestore()
  const [pending, setPending] = createSignal(!!props.messageID)

  const fork = async (messageID?: string) => {
    setPending(true)
    const message = messageID ? data.session.message.get(props.sessionID, messageID) : undefined
    const prompt =
      message?.type === "user"
        ? await restorePrompt(message, { allowMissing: false }).catch((error) => {
            toast.show({ message: errorMessage(error), variant: "error", duration: 5000 })
            return null
          })
        : undefined
    if (prompt === null) return dialog.clear()
    const result = await client.api.session
      .fork({
        sessionID: props.sessionID,
        before: messageID,
      })
      .catch((error) => {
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
    if (props.messageID) return void fork(props.messageID)
    const controller = new AbortController()
    onCleanup(() => controller.abort())
    void data.session.message.loadMore(props.sessionID, { all: true, signal: controller.signal }).catch((error) => {
      if (!controller.signal.aborted) toast.error(error)
    })
  })

  const options = createMemo((): DialogSelectOption<string | undefined>[] => [
    {
      title: "Full session",
      value: undefined,
      onSelect: () => fork(),
    },
    ...data.session.message
      .list(props.sessionID)
      .toReversed()
      .flatMap((message): DialogSelectOption<string>[] => {
        return historyEntries(message).map((entry) => ({
          title: entry.title.replace(/\s+/g, " ").slice(0, 240),
          value: entry.callID ? message.id + ":" + entry.callID : message.id,
          description: entry.detail,
          footer: message.type === "user" ? Locale.time(message.time.created) : entry.kind,
          onSelect: () =>
            entry.question && entry.callID && props.onQuestion
              ? props.onQuestion(message.id, entry.callID)
              : fork(message.id),
        }))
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
