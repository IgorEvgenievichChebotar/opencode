import { createMemo } from "solid-js"
import { useRenderer } from "@opentui/solid"
import { useData } from "../../context/data"
import { DialogSelect, type DialogSelectOption } from "../../ui/dialog-select"
import { useClipboard } from "../../context/clipboard"
import { useToast } from "../../ui/toast"
import { useClient } from "../../context/client"
import { errorMessage } from "../../util/error"
import { Locale } from "../../util/locale"
import { DialogFork } from "./dialog-fork"
import { usePromptRestore } from "../../prompt/restore"
import { appendToSessionPrompt } from "../../component/prompt/draft-stash"
import { answeredQuestions, assistantCopyText, nextMessageID } from "./history-entries"

export function DialogMessage(props: {
  messageID: string
  sessionID: string
  onQuestion?: (messageID: string, callID: string, mode?: "fork" | "revert") => void
  onMove?: (messageID: string) => void
}) {
  const data = useData()
  const clipboard = useClipboard()
  const toast = useToast()
  const client = useClient()
  const renderer = useRenderer()
  const restorePrompt = usePromptRestore()
  const message = createMemo(() => data.session.message.get(props.sessionID, props.messageID))

  const stageRevert = (targetMessageID: string, restoreUser = false) => {
    const value = message()
    const { sessionID } = props
    // The composer changes only once the revert is staged, so a failed revert leaves the draft alone.
    void (async () => {
      if (data.session.status(sessionID) === "running") {
        await client.api.session.interrupt({ sessionID })
        await client.api.experimental.session.wait({ sessionID })
      }
      const restored = restoreUser && value?.type === "user" ? await restorePrompt(value) : undefined
      await client.api.session.revert.stage({ sessionID, messageID: targetMessageID })
      if (restored) appendToSessionPrompt(sessionID, restored, renderer.widthMethod)
    })().catch((error) => toast.show({ message: errorMessage(error), variant: "error", duration: 5000 }))
  }

  const options = createMemo((): DialogSelectOption<string>[] => {
    const value = message()
    const items: DialogSelectOption<string>[] = []

    if (props.onMove || value?.type === "user") {
      items.push({
        title: "Jump to",
        value: "message.jump",
        description: "view message in session",
        onSelect: (dialog) => {
          props.onMove?.(props.messageID)
          dialog.clear()
        },
      })
    }

    if (value?.type === "user") {
      items.push(
        {
          title: "Revert",
          value: "session.revert",
          description: "undo messages and file changes",
          onSelect: (dialog) => {
            stageRevert(props.messageID, true)
            dialog.clear()
          },
        },
        {
          title: "Copy",
          value: "message.copy",
          description: "message text to clipboard",
          onSelect: async (dialog) => {
            try {
              await clipboard.write(value.text)
              dialog.clear()
            } catch (error) {
              toast.error(error)
            }
          },
        },
        {
          title: "Fork",
          value: "session.fork",
          description: "create a new session",
          onSelect: (dialog) => {
            dialog.replace(() => <DialogFork sessionID={props.sessionID} messageID={props.messageID} mode="before" />)
          },
        },
      )
      return items
    }

    if (value?.type === "assistant") {
      const nextID = nextMessageID(data.session.message.list(props.sessionID), props.messageID)
      items.push(
        {
          title: "Fork from here",
          value: "session.fork.after",
          description: "new session keeping this response",
          onSelect: (dialog) => {
            dialog.replace(() => (
              <DialogFork
                sessionID={props.sessionID}
                messageID={props.messageID}
                mode="after"
                onQuestion={props.onQuestion}
              />
            ))
          },
        },
        {
          title: "Fork before",
          value: "session.fork.before",
          description: "new session before this step",
          onSelect: (dialog) => {
            dialog.replace(() => (
              <DialogFork
                sessionID={props.sessionID}
                messageID={props.messageID}
                mode="before"
                onQuestion={props.onQuestion}
              />
            ))
          },
        },
        {
          title: "Revert",
          value: "session.revert",
          description: "undo this step and later changes",
          onSelect: (dialog) => {
            stageRevert(props.messageID)
            dialog.clear()
          },
        },
      )
      if (nextID) {
        items.push({
          title: "Revert after",
          value: "session.revert.after",
          description: "keep this response and undo later steps",
          onSelect: (dialog) => {
            stageRevert(nextID)
            dialog.clear()
          },
        })
      }
      if (props.onQuestion) {
        for (const item of answeredQuestions(value)) {
          const questionTitle = item.prior.questions.map((q) => q.question).join(" · ")
          items.push({
            title: "Edit question answer",
            value: `question.edit.${item.callID}`,
            description: Locale.truncate(questionTitle, 64),
            onSelect: () => {
              props.onQuestion?.(props.messageID, item.callID)
            },
          })
        }
      }
      items.push({
        title: "Copy",
        value: "message.copy",
        description: "message text to clipboard",
        onSelect: async (dialog) => {
          try {
            await clipboard.write(assistantCopyText(value))
            dialog.clear()
          } catch (error) {
            toast.error(error)
          }
        },
      })
      return items
    }

    items.push({
      title: "Revert",
      value: "session.revert",
      description: "undo messages and file changes",
      onSelect: (dialog) => {
        stageRevert(props.messageID)
        dialog.clear()
      },
    })
    if (value && "text" in value && typeof value.text === "string") {
      const text = value.text
      items.push({
        title: "Copy",
        value: "message.copy",
        description: "message text to clipboard",
        onSelect: async (dialog) => {
          try {
            await clipboard.write(text)
            dialog.clear()
          } catch (error) {
            toast.error(error)
          }
        },
      })
    }
    return items
  })

  return (
    <DialogSelect
      title="Message Actions"
      searchInTitle
      titlePlaceholder="Search actions"
      options={options()}
    />
  )
}
