import { createMemo, createSignal, For, Show } from "solid-js"
import { createStore } from "solid-js/store"
import { useNavigate } from "@solidjs/router"
import type { SessionQuestionRevisionInput } from "@opencode/session-ui/actions"
import { Button } from "@opencode/ui/button"
import { useDialog } from "@opencode/ui/context/dialog"
import { useI18n } from "@opencode/ui/context/i18n"
import { Dialog, DialogBody, DialogFooter, DialogHeader, DialogTitle } from "@opencode/ui/dialog"
import { Icon } from "@opencode/ui/icon"
import { Loader } from "@opencode/ui/loader"
import { TextInput } from "@opencode/ui/text-input"
import { useLanguage } from "@/runtime/i18n/language"
import { useServerSDK } from "@/runtime/server/client"
import { useData, useServer } from "@/runtime/server/current"
import { showToast } from "@/shell/notifications/toast"
import { sessionHref } from "@/shell/routes/session"

export function DialogQuestionRevision(props: { input: SessionQuestionRevisionInput }) {
  const dialog = useDialog()
  const server = useServerSDK()
  const serverInfo = useServer()
  const data = useData()
  const navigate = useNavigate()
  const language = useLanguage()
  const i18n = useI18n()

  const initialSelected = props.input.questions.map((_, index) => [...(props.input.answers[index] ?? [])])
  const initialCustom = props.input.questions.map((q, index) => {
    const known = new Set(q.options.map((opt) => opt.label))
    return (props.input.answers[index] ?? []).filter((entry) => !known.has(entry)).join(", ")
  })

  const [selected, setSelected] = createStore<string[][]>(initialSelected)
  const [custom, setCustom] = createStore<string[]>(initialCustom)
  const [submitting, setSubmitting] = createSignal<"fork" | "revert" | undefined>()

  const toggle = (qIndex: number, label: string, multiple?: boolean) => {
    if (submitting()) return
    const current = selected[qIndex] ?? []
    if (!multiple) {
      setSelected(qIndex, [label])
      setCustom(qIndex, "")
      return
    }
    const next = current.includes(label) ? current.filter((item) => item !== label) : [...current, label]
    setSelected(qIndex, next)
  }

  const finalAnswers = createMemo(() =>
    props.input.questions.map((q, index) => {
      const known = new Set(q.options.map((opt) => opt.label))
      const base = (selected[index] ?? []).filter((item) => known.has(item))
      const extra = custom[index]?.trim()
      if (!q.multiple) return extra ? [extra] : base.slice(0, 1)
      return extra ? [...base, extra] : base
    }),
  )

  const submit = async (mode: "fork" | "revert") => {
    if (submitting()) return
    setSubmitting(mode)
    try {
      if (mode === "revert" && data.session.status(props.input.sessionID) === "running") {
        await server.api.session.interrupt({ sessionID: props.input.sessionID })
        await server.api.experimental.session.wait({ sessionID: props.input.sessionID })
      }
      const target = await server.api.session.reviseQuestion({
        sessionID: props.input.sessionID,
        messageID: props.input.messageID,
        mode,
        revision: {
          callID: props.input.callID,
          answers: finalAnswers(),
        },
        previous: props.input.answers.map((row) => [...row]),
      })
      dialog.close()
      if (mode === "fork") {
        data.session.remember(target)
        navigate(sessionHref(serverInfo.key, target.id))
      }
    } catch (error) {
      showToast({
        title: language.t("common.requestFailed"),
        description: error instanceof Error ? error.message : String(error),
      })
      setSubmitting(undefined)
    }
  }

  const preferredMode = () => props.input.mode ?? "revert"

  return (
    <Dialog size="large" fit>
      <DialogHeader>
        <DialogTitle>{i18n.t("ui.message.editAnswers")}</DialogTitle>
      </DialogHeader>
      <DialogBody class="flex flex-col gap-5 overflow-y-auto px-5 py-4">
        <For each={props.input.questions}>
          {(question, qIndex) => {
            const currentCustom = () => custom[qIndex()] ?? ""
            const chosen = () => new Set(selected[qIndex()] ?? [])
            return (
              <div class="flex flex-col gap-2">
                <div class="text-14-medium text-v2-text-text-base">{question.question}</div>
                <div class="flex flex-col gap-1.5">
                  <For each={question.options}>
                    {(option) => {
                      const active = () => chosen().has(option.label) && (question.multiple || !currentCustom().trim())
                      return (
                        <button
                          type="button"
                          disabled={!!submitting()}
                          onClick={() => toggle(qIndex(), option.label, question.multiple)}
                          classList={{
                            "flex w-full items-start gap-2.5 rounded-lg border px-3 py-2 text-left transition-colors hover:bg-v2-background-bg-layer-01 focus-visible:outline-none":
                              true,
                            "border-v2-border-border-base bg-v2-background-bg-layer-01": active(),
                            "border-v2-border-border-subtle bg-transparent": !active(),
                          }}
                        >
                          <span class="mt-0.5 flex size-4 shrink-0 items-center justify-center text-v2-icon-icon-base">
                            <Icon name={active() ? "check" : "dot-grid"} size="small" />
                          </span>
                          <span class="flex min-w-0 flex-1 flex-col">
                            <span class="text-13-medium text-v2-text-text-base">{option.label}</span>
                            <Show when={option.description}>
                              <span class="text-12-regular text-v2-text-text-muted">{option.description}</span>
                            </Show>
                          </span>
                        </button>
                      )
                    }}
                  </For>
                  <Show when={question.custom !== false}>
                    <div class="mt-1">
                      <TextInput
                        appearance="base"
                        class="!w-full"
                        value={currentCustom()}
                        disabled={!!submitting()}
                        placeholder={i18n.t("ui.question.custom.answerPlaceholder")}
                        onInput={(event) => {
                          setCustom(qIndex(), event.currentTarget.value)
                          if (!question.multiple && event.currentTarget.value.trim()) {
                            setSelected(qIndex(), [])
                          }
                        }}
                      />
                    </div>
                  </Show>
                </div>
              </div>
            )
          }}
        </For>
      </DialogBody>
      <DialogFooter>
        <div class="flex w-full items-center justify-end gap-2">
          <Button variant="ghost" disabled={!!submitting()} onClick={() => dialog.close()}>
            {language.t("common.cancel")}
          </Button>
          <Button
            variant={preferredMode() === "fork" ? "submit" : "outline"}
            disabled={!!submitting()}
            onClick={() => void submit("fork")}
          >
            <Show when={submitting() === "fork"} fallback={<Icon name="fork" size="small" />}>
              <Loader class="size-3.5" />
            </Show>
            {i18n.t("ui.message.editAndFork")}
          </Button>
          <Button
            variant={preferredMode() === "revert" ? "submit" : "outline"}
            disabled={!!submitting()}
            onClick={() => void submit("revert")}
          >
            <Show when={submitting() === "revert"} fallback={<Icon name="reset" size="small" />}>
              <Loader class="size-3.5" />
            </Show>
            {i18n.t("ui.message.editAndRevert")}
          </Button>
        </div>
      </DialogFooter>
    </Dialog>
  )
}
