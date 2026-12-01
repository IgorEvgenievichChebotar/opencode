import { createContext, useContext, type Accessor, type ParentProps } from "solid-js"
import type { SessionUserActions } from "../actions"

export type PartActionsContextValue = {
  sessionID: Accessor<string | undefined>
  messageID: Accessor<string | undefined>
  partID: Accessor<string | undefined>
  nextMessageID: Accessor<string | undefined>
  actions: Accessor<SessionUserActions | undefined>
}

const PartActionsContext = createContext<PartActionsContextValue>()

export function PartActionsProvider(
  props: ParentProps<{
    sessionID?: string
    messageID?: string
    partID?: string
    nextMessageID?: string
    actions?: SessionUserActions
  }>,
) {
  return (
    <PartActionsContext.Provider
      value={{
        sessionID: () => props.sessionID,
        messageID: () => props.messageID,
        partID: () => props.partID,
        nextMessageID: () => props.nextMessageID,
        actions: () => props.actions,
      }}
    >
      {props.children}
    </PartActionsContext.Provider>
  )
}

export function usePartActions() {
  return useContext(PartActionsContext)
}
