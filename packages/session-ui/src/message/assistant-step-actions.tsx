import { createSignal, Show } from "solid-js"
import { useI18n } from "@opencode/ui/context/i18n"
import { Icon } from "@opencode/ui/icon"
import { IconButton } from "@opencode/ui/icon-button"
import { Menu } from "@opencode/ui/menu"
import { Tooltip } from "@opencode/ui/tooltip"
import type { SessionUserActions } from "../actions"
import { usePartActions } from "./part-actions-context"

const stopClick = (event: MouseEvent) => event.stopPropagation()
const keepFocus = (event: MouseEvent) => event.preventDefault()

export function AssistantForkAction(props: {
  sessionID: string
  messageID: string
  fork: NonNullable<SessionUserActions["fork"]>
  onOpenChange?: (open: boolean) => void
}) {
  const i18n = useI18n()
  const [open, setOpen] = createSignal(false)

  return (
    <Menu
      gutter={4}
      placement="top-start"
      onOpenChange={(value) => {
        setOpen(value)
        props.onOpenChange?.(value)
      }}
    >
      <Tooltip appearance="compact" value={i18n.t("ui.message.forkMessage")} placement="top" gutter={4} forceOpen={open() ? false : undefined}>
        <Menu.Trigger
          as={IconButton}
          icon={<Icon name="fork" />}
          size="small"
          variant="ghost-muted"
          onMouseDown={keepFocus}
          onClick={stopClick}
          aria-label={i18n.t("ui.message.forkMessage")}
        />
      </Tooltip>
      <Menu.Portal>
        <Menu.Content>
          <Menu.Item onSelect={() => void props.fork({ sessionID: props.sessionID, messageID: props.messageID, mode: "after" })}>
            <Icon name="fork" />
            {i18n.t("ui.message.forkMessage")}
          </Menu.Item>
          <Menu.Item onSelect={() => void props.fork({ sessionID: props.sessionID, messageID: props.messageID, mode: "before" })}>
            <Icon name="fork" />
            {i18n.t("ui.message.forkBefore")}
          </Menu.Item>
        </Menu.Content>
      </Menu.Portal>
    </Menu>
  )
}

export function AssistantRevertAction(props: {
  sessionID: string
  messageID: string
  nextMessageID?: string
  revert: NonNullable<SessionUserActions["revert"]>
  onOpenChange?: (open: boolean) => void
}) {
  const i18n = useI18n()
  const [open, setOpen] = createSignal(false)

  return (
    <Show
      when={props.nextMessageID}
      fallback={
        <Tooltip appearance="compact" value={i18n.t("ui.message.revertMessage")} placement="top" gutter={4}>
          <IconButton
            icon={<Icon name="reset" />}
            size="small"
            variant="ghost-muted"
            onMouseDown={keepFocus}
            onClick={(event: MouseEvent) => {
              event.stopPropagation()
              void props.revert({ sessionID: props.sessionID, messageID: props.messageID })
            }}
            aria-label={i18n.t("ui.message.revertMessage")}
          />
        </Tooltip>
      }
    >
      {(nextID) => (
        <Menu
          gutter={4}
          placement="top-start"
          onOpenChange={(value) => {
            setOpen(value)
            props.onOpenChange?.(value)
          }}
        >
          <Tooltip appearance="compact" value={i18n.t("ui.message.revertMessage")} placement="top" gutter={4} forceOpen={open() ? false : undefined}>
            <Menu.Trigger
              as={IconButton}
              icon={<Icon name="reset" />}
              size="small"
              variant="ghost-muted"
              onMouseDown={keepFocus}
              onClick={stopClick}
              aria-label={i18n.t("ui.message.revertMessage")}
            />
          </Tooltip>
          <Menu.Portal>
            <Menu.Content>
              <Menu.Item onSelect={() => void props.revert({ sessionID: props.sessionID, messageID: props.messageID })}>
                <Icon name="reset" />
                {i18n.t("ui.message.revertMessage")}
              </Menu.Item>
              <Menu.Item onSelect={() => void props.revert({ sessionID: props.sessionID, messageID: nextID() })}>
                <Icon name="reset" />
                {i18n.t("ui.message.revertAfter")}
              </Menu.Item>
            </Menu.Content>
          </Menu.Portal>
        </Menu>
      )}
    </Show>
  )
}

export function AssistantStepMenu(props: {
  onEditQuestion?: (mode: "fork" | "revert") => void
  onOpenChange?: (open: boolean) => void
  icon?: "edit" | "outline-dots"
  label?: string
}) {
  const i18n = useI18n()
  const ctx = usePartActions()
  const [open, setOpen] = createSignal(false)

  const sessionID = () => ctx?.sessionID()
  const messageID = () => ctx?.messageID()
  const nextMessageID = () => ctx?.nextMessageID()
  const actions = () => ctx?.actions()
  const hasActions = () =>
    Boolean(props.onEditQuestion) ||
    Boolean(sessionID() && messageID() && (actions()?.fork || actions()?.revert))

  const label = () => props.label ?? i18n.t("ui.message.moreActions")

  return (
    <Show when={hasActions()}>
      <Menu
        gutter={4}
        placement="top-end"
        onOpenChange={(value) => {
          setOpen(value)
          props.onOpenChange?.(value)
        }}
      >
        <Tooltip appearance="compact" value={label()} placement="top" gutter={4} forceOpen={open() ? false : undefined}>
          <Menu.Trigger
            as={IconButton}
            icon={<Icon name={props.icon ?? "outline-dots"} />}
            size="small"
            variant="ghost-muted"
            onMouseDown={keepFocus}
            onClick={stopClick}
            aria-label={label()}
          />
        </Tooltip>
        <Menu.Portal>
          <Menu.Content>
            <Show when={props.onEditQuestion}>
              {(edit) => (
                <>
                  <Menu.Item onSelect={() => edit()("revert")}>
                    <Icon name="reset" />
                    {i18n.t("ui.message.editAndRevert")}
                  </Menu.Item>
                  <Menu.Item onSelect={() => edit()("fork")}>
                    <Icon name="fork" />
                    {i18n.t("ui.message.editAndFork")}
                  </Menu.Item>
                  <Show when={sessionID() && messageID() && (actions()?.fork || actions()?.revert)}>
                    <Menu.Separator />
                  </Show>
                </>
              )}
            </Show>
            <Show when={sessionID() && messageID() && actions()?.fork}>
              <Menu.Item
                onSelect={() =>
                  void actions()!.fork!({ sessionID: sessionID()!, messageID: messageID()!, mode: "after" })
                }
              >
                <Icon name="fork" />
                {i18n.t("ui.message.forkMessage")}
              </Menu.Item>
              <Menu.Item
                onSelect={() =>
                  void actions()!.fork!({ sessionID: sessionID()!, messageID: messageID()!, mode: "before" })
                }
              >
                <Icon name="fork" />
                {i18n.t("ui.message.forkBefore")}
              </Menu.Item>
            </Show>
            <Show when={sessionID() && messageID() && actions()?.revert}>
              <Show when={actions()?.fork}>
                <Menu.Separator />
              </Show>
              <Menu.Item
                onSelect={() => void actions()!.revert!({ sessionID: sessionID()!, messageID: messageID()! })}
              >
                <Icon name="reset" />
                {i18n.t("ui.message.revertMessage")}
              </Menu.Item>
              <Show when={nextMessageID()}>
                {(nextID) => (
                  <Menu.Item onSelect={() => void actions()!.revert!({ sessionID: sessionID()!, messageID: nextID() })}>
                    <Icon name="reset" />
                    {i18n.t("ui.message.revertAfter")}
                  </Menu.Item>
                )}
              </Show>
            </Show>
          </Menu.Content>
        </Menu.Portal>
      </Menu>
    </Show>
  )
}
