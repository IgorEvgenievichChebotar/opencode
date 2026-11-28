import { expect, test } from "bun:test"
import { createAppFixture } from "./fixture/app"
import { agent, model, session } from "./fixture/local"
import { directory, json } from "./fixture/tui-client"

async function historyApp() {
  const selected = { providerID: "provider", id: "History Model" }
  const info = { ...session("ses_history_" + crypto.randomUUID(), selected), outcome: "interrupted" }
  const base = "/api/session/" + info.id
  const step = {
    type: "assistant",
    id: "msg_tools",
    agent: "build",
    model: selected,
    time: { created: 2, completed: 3 },
    finish: "tool-calls",
    content: [
      {
        type: "tool",
        name: "read",
        id: "call_read",
        time: { created: 2, completed: 3 },
        state: { status: "completed", input: { filePath: "design.md" }, content: [{ type: "text", text: "Design" }] },
      },
    ],
  }
  const messages = [
    {
      ...step,
      id: "msg_answer",
      time: { created: 4, completed: 5 },
      finish: "stop",
      content: [{ type: "text", text: "Here is the design" }],
    },
    step,
    { type: "user", id: "msg_first", text: "Review the design", time: { created: 1 } },
  ]
  const actions: { path: string; body?: unknown }[] = []
  const app = await createAppFixture({
    width: 110,
    height: 36,
    args: { sessionID: info.id },
    config: { animations: false, tabs: { enabled: false } },
    fetch: async (url, req) => {
      if (url.pathname === "/api/agent") return json({ location: { directory }, data: [agent("build")] })
      if (url.pathname === "/api/model") return json({ location: { directory }, data: [model(selected.id)] })
      if (url.pathname === "/api/session") return json({ data: [info], cursor: {} })
      if (url.pathname === base) return json({ data: info })
      if (!url.pathname.startsWith(base + "/")) return
      const path = url.pathname.slice(base.length + 1)
      if (req.method === "POST" && ["prompt", "resume", "fork", "revert/stage"].includes(path)) {
        const body = await req.text()
        actions.push({ path, body: body ? JSON.parse(body) : undefined })
        return path === "resume" ? new Response(null, { status: 204 }) : json({ data: info })
      }
      if (["message", "inbox", "permission"].includes(path))
        return json({ data: path === "message" ? messages : [], cursor: {} })
    },
  })
  await app.waitForFrame((frame) => frame.includes("Here is the design") && frame.includes("Press Enter to resume"))
  return Object.assign(app, { actions })
}

for (const command of ["", "/resume-here"]) {
  test(
    "resumes an interrupted session without submitting a prompt via " + (command || "Enter"),
    async () => {
      await using app = await historyApp()
      if (command) await app.mockInput.typeText(command)
      app.mockInput.pressEnter()
      await app.waitForFrame(() => app.actions.length > 0)
      expect(app.actions).toEqual([{ path: "resume", body: undefined }])
    },
    20000,
  )
}

for (const [command, item, id] of [
  ["/timeline", "read design.md", "msg_tools"],
  ["/fork", "Here is the design", "msg_answer"],
]) {
  test(
    command + " selects " + item,
    async () => {
      await using app = await historyApp()
      await app.mockInput.typeText(command)
      app.mockInput.pressEnter()
      await app.waitForFrame(
        (frame) =>
          frame.includes(command === "/fork" ? "Fork session" : "Timeline") && frame.includes("read design.md"),
      )
      await app.mockInput.typeText(item)
      app.mockInput.pressEnter()
      if (command === "/timeline") {
        await app.waitForFrame((frame) => frame.includes("Message Actions"))
        await app.mockInput.typeText("Revert")
        app.mockInput.pressEnter()
      }
      await app.waitForFrame(() => app.actions.length > 0)
      expect(app.actions).toEqual(
        command === "/fork"
          ? [{ path: "fork", body: { before: id } }]
          : [{ path: "revert/stage", body: { messageID: id } }],
      )
    },
    20000,
  )
}
