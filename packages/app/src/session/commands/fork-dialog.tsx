import { Component, createMemo, For, Show } from "solid-js"
import { useParams } from "@solidjs/router"
import type { SessionMessageAssistant, SessionMessageInfo } from "@opencode/client/promise"
import type { SessionQuestionChoice } from "@opencode/session-ui/actions"
import { useData } from "@/runtime/server/current"
import { useDialog } from "@opencode/ui/context/dialog"
import { Dialog, DialogBody, DialogTitle, DialogTitleGroup } from "@opencode/ui/dialog"
import { useFilteredList } from "@opencode/ui/hooks"
import { Icon } from "@opencode/ui/icon"
import { Loader } from "@opencode/ui/loader"
import { MenuScroll } from "@opencode/ui/menu-scroll"
import { TextInput } from "@opencode/ui/text-input"
import { useLanguage } from "@/runtime/i18n/language"
import { createSessionForkController } from "@/session/fork"
import { DialogQuestionRevision } from "./question-revision-dialog"
import "@/shell/commands/dialog.css"
import "@/shell/palette-menu.css"
import "@/shell/search-list.css"

interface ForkableMessage {
  id: string
  messageID?: string
  mode?: "before" | "after"
  text: string
  time: string
  question?: {
    callID: string
    questions: ReadonlyArray<SessionQuestionChoice>
    answers: string[][]
  }
}

function summarizeAssistant(message: SessionMessageAssistant) {
  const texts = message.content
    .filter((part) => part.type === "text")
    .map((part) => part.text.replace(/\s+/g, " ").trim())
    .filter(Boolean)
  if (texts.length > 0) return texts[0]!.slice(0, 200)
  const tools = message.content.filter((part) => part.type === "tool")
  if (tools.length > 0) {
    return tools.map((tool) => tool.name).join(", ").slice(0, 200)
  }
  return `${message.agent} step`
}

function answeredQuestions(message: SessionMessageAssistant) {
  return message.content.flatMap((part) => {
    if (part.type !== "tool" || part.name !== "question" || part.state.status !== "completed") return []
    const input = typeof part.state.input === "object" && part.state.input ? (part.state.input as Record<string, unknown>) : undefined
    const meta = typeof part.state.metadata === "object" && part.state.metadata ? (part.state.metadata as Record<string, unknown>) : undefined
    const rawQuestions = Array.isArray(input?.questions) ? input.questions : []
    const rawAnswers = Array.isArray(meta?.answers) ? meta.answers : []
    if (rawQuestions.length === 0 || rawAnswers.length === 0) return []
    const questions = rawQuestions.flatMap((item): SessionQuestionChoice[] => {
      if (!item || typeof item !== "object") return []
      const q = item as Record<string, unknown>
      if (typeof q.question !== "string") return []
      const options = Array.isArray(q.options)
        ? q.options.flatMap((opt) =>
            opt && typeof opt === "object" && typeof (opt as Record<string, unknown>).label === "string"
              ? [
                  {
                    label: (opt as Record<string, unknown>).label as string,
                    description:
                      typeof (opt as Record<string, unknown>).description === "string"
                        ? ((opt as Record<string, unknown>).description as string)
                        : "",
                  },
                ]
              : [],
          )
        : []
      return [
        {
          header: typeof q.header === "string" ? q.header : "",
          question: q.question,
          options,
          multiple: typeof q.multiple === "boolean" ? q.multiple : undefined,
          custom: typeof q.custom === "boolean" ? q.custom : undefined,
        },
      ]
    })
    if (questions.length === 0) return []
    const answers = rawAnswers.map((row) => (Array.isArray(row) ? row.filter((x): x is string => typeof x === "string") : []))
    return [{ callID: part.id, questions, answers }]
  })
}

function toForkableEntries(messages: ReadonlyArray<SessionMessageInfo>): ForkableMessage[] {
  const result: ForkableMessage[] = []
  for (const message of messages) {
    if (message.type === "user" && message.text) {
      result.push({
        id: message.id,
        messageID: message.id,
        mode: "before",
        text: message.text.replace(/\n/g, " ").slice(0, 200),
        time: formatTime(new Date(message.time.created)),
      })
      continue
    }
    if (message.type === "assistant") {
      const questions = answeredQuestions(message)
      for (const q of questions) {
        result.push({
          id: `${message.id}:${q.callID}`,
          messageID: message.id,
          mode: "after",
          text: `${q.questions.map((x) => x.question).join(" · ")} — ${q.answers.map((a) => a.join(", ")).join(" · ")}`.slice(0, 200),
          time: `Question · ${formatTime(new Date(message.time.created))}`,
          question: q,
        })
      }
      const hasNonQuestion = message.content.some((part) => part.type !== "tool" || part.name !== "question")
      if (hasNonQuestion || questions.length === 0) {
        result.push({
          id: message.id,
          messageID: message.id,
          mode: "after",
          text: summarizeAssistant(message),
          time: `${message.agent} · ${formatTime(new Date(message.time.created))}`,
        })
      }
    }
  }
  return result.reverse()
}

function formatTime(date: Date): string {
  return date.toLocaleTimeString(undefined, { timeStyle: "short" })
}

export const DialogFork: Component = () => {
  const params = useParams()
  const data = useData()
  const dialog = useDialog()

  // A close from inside the dialog targets its own layer, and the controller stops once that layer starts closing.
  const fork = createSessionForkController({
    surface: "dialog",
    closing: () => dialog.closing,
    onClose: () => dialog.close(),
  })

  const messages = createMemo((): ForkableMessage[] => {
    const sessionID = params.id

    if (!sessionID) return []

    return toForkableEntries(data.session.message.list(sessionID))
  })

  const handleSelect = (id: string) => {
    const sessionID = params.id
    const item = messages().find((entry) => entry.id === id)
    if (!sessionID || !item) return
    if (item.question) {
      const q = item.question
      dialog.show(() => (
        <DialogQuestionRevision
          input={{
            sessionID,
            messageID: item.messageID ?? item.id,
            callID: q.callID,
            questions: q.questions,
            answers: q.answers,
            mode: "fork",
          }}
        />
      ))
      return
    }
    void fork.fork({ sessionID, messageID: item.messageID ?? item.id, mode: item.mode ?? "before" })
  }

  return (
    <ForkDialog
      messages={messages()}
      disabled={fork.view().disabled}
      pendingMessageID={fork.view().pendingMessageID}
      onSelect={handleSelect}
    />
  )
}

export function ForkDialog(props: {
  messages: ForkableMessage[]
  disabled?: boolean
  pendingMessageID?: string
  onSelect: (messageID: string) => void
}) {
  const language = useLanguage()

  const select = (item: ForkableMessage | undefined) => {
    if (item && !props.disabled) props.onSelect(item.id)
  }

  const list = useFilteredList({
    items: () => props.messages,
    key: (x) => x.id,
    filterKeys: ["text"],
    onSelect: select,
  })

  let resultsRef: HTMLDivElement | undefined

  const onKeyDown = (event: KeyboardEvent) => {
    // While a fork runs the list holds still; Escape still reaches the dialog and cancels it.
    if (props.disabled) {
      if (event.key === "Enter" || event.key === "ArrowUp" || event.key === "ArrowDown") event.preventDefault()

      return
    }

    // The pointer leaving the rows clears the highlight, so Enter then forks from the newest match.
    if (event.key === "Enter" && !event.isComposing && !list.active()) {
      event.preventDefault()
      select(list.flat()[0])

      return
    }

    list.onKeyDown(event)
    const active = list.active()

    if (!active) return
    resultsRef?.querySelector(`[data-option-key="${CSS.escape(active)}"]`)?.scrollIntoView({ block: "nearest" })
  }

  return (
    <Dialog class="command-palette command-palette-compact fork-dialog" size="large" fit>
      <div class="sr-only">
        <DialogTitle>{language.t("command.session.fork")}</DialogTitle>
      </div>
      <DialogBody class="command-palette-body">
        <div class="palette-menu-search" data-slot="search-list-search">
          <TextInput
            type="search"
            appearance="base"
            class="!w-full"
            leadingIcon={<Icon name="magnifying-glass" />}
            value={list.filter()}
            readOnly={props.disabled}
            onInput={(event) => list.onInput(event.currentTarget.value)}
            onKeyDown={onKeyDown}
            placeholder={language.t("common.search.placeholder")}
            spellcheck={false}
            autocorrect="off"
            autocomplete="off"
            autocapitalize="off"
            autofocus
            aria-label={language.t("common.search.placeholder")}
            showClearButton={!props.disabled && !!list.filter()}
            clearIcon="close"
            clearLabel={language.t("common.clear")}
            onClearClick={() => list.clear()}
          />
        </div>
        <div class="fork-dialog-section">
          <DialogTitleGroup description={language.t("dialog.fork.description")} />
        </div>
        <MenuScroll class="min-h-0 flex-1" viewportClass="search-list-scroll" viewportRef={(el) => (resultsRef = el)}>
          <Show
            when={list.flat().length > 0}
            fallback={
              <div class="search-list-empty">
                {language.t(props.messages.length > 0 ? "dialog.fork.search.empty" : "dialog.fork.empty")}
              </div>
            }
          >
            <div role="listbox" class="search-list-results" data-slot="search-list-results">
              <For each={list.flat()}>
                {(item) => (
                  <button
                    type="button"
                    role="option"
                    aria-selected={list.active() === item.id}
                    aria-busy={props.pendingMessageID === item.id || undefined}
                    disabled={props.disabled}
                    data-option-key={item.id}
                    data-active={list.active() === item.id ? "" : undefined}
                    data-slot="search-list-row"
                    class="search-list-row"
                    onMouseMove={() => !props.disabled && list.setActive(item.id)}
                    onMouseLeave={() => !props.disabled && list.setActive("")}
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => select(item)}
                  >
                    <span class="search-list-row-text">
                      <span class="search-list-title" data-weight="regular" dir="auto">
                        {item.text}
                      </span>
                    </span>
                    <span class="search-list-trailing" dir="auto">
                      <Show when={props.pendingMessageID === item.id} fallback={item.time}>
                        <Loader class="size-3 shrink-0" />
                      </Show>
                    </span>
                  </button>
                )}
              </For>
            </div>
          </Show>
        </MenuScroll>
      </DialogBody>
    </Dialog>
  )
}
