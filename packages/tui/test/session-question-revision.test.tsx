import { expect, test } from "bun:test"
import { createAppFixture } from "./fixture/app"
import { directory, json } from "./fixture/tui-client"

const session = {
  id: "ses_colour",
  title: "Colour",
  projectID: "proj_test",
  location: { directory },
  cost: 0,
  tokens: { input: 0, output: 0, reasoning: 0, cache: { read: 0, write: 0 } },
  time: { created: 0, updated: 0 },
}
const messages = [
  {
    type: "assistant",
    id: "msg_b",
    agent: "build",
    model: { providerID: "fixture", id: "fixture" },
    finish: "tool-calls",
    time: { created: 2, completed: 3 },
    content: [
      {
        type: "tool",
        name: "question",
        id: "palette",
        time: { created: 2, completed: 3 },
        state: {
          status: "completed",
          input: {
            questions: [
              {
                header: "Colour",
                question: "Pick a colour?",
                options: [
                  { label: "Blue", description: "The cool colour" },
                  { label: "Red", description: "The warm colour" },
                ],
              },
            ],
          },
          metadata: { answers: [["Red"]] },
          content: [{ type: "text", text: "Red" }],
        },
      },
    ],
  },
  { type: "user", id: "msg_a", text: "Design my room", time: { created: 1 } },
]

for (const mode of ["fork", "revert"] as const) {
  test(`edits a previously submitted answer via ${mode}`, async () => {
    const requests: unknown[] = []
    await using app = await createAppFixture({
      width: 112,
      height: 36,
      config: { animations: false, tabs: { enabled: false } },
      args: { sessionID: session.id },
      fetch: async (url, req) => {
        if (url.pathname === "/api/session") return json({ data: [session], cursor: {} })
        if (url.pathname === "/api/session/" + session.id) return json({ data: session })
        if (url.pathname.endsWith("/question/revise")) {
          requests.push(await req.json())
          return json({ data: session })
        }
        if (
          url.pathname.startsWith("/api/session/" + session.id + "/") &&
          /\/(message|inbox|permission)$/.test(url.pathname)
        )
          return json({ data: url.pathname.endsWith("/message") ? messages : [], cursor: {} })
      },
    })
    await app.waitForFrame((f) => f.includes("Design my room"))
    const open = async () => {
      await app.mockInput.typeText(mode === "fork" ? "/fork" : "/timeline")
      app.mockInput.pressEnter()
      await app.waitForFrame(
        (f) => f.includes(mode === "fork" ? "Fork session" : "Timeline") && f.includes("Pick a colour?"),
      )
      await app.mockInput.typeText("Pick a colour")
      app.mockInput.pressEnter()
      if (mode === "revert") {
        await app.waitForFrame((f) => f.includes("Question Actions"))
        app.mockInput.pressEnter()
      }
      await app.waitForFrame(
        (f) =>
          f.includes("The warm colour") && f.includes(mode === "fork" ? "Fork from question" : "Revert to question"),
      )
    }
    await open()
    app.mockInput.pressEscape()
    await app.waitForFrame((f) => !f.includes("The warm colour"))
    expect(requests).toEqual([])
    await open()
    app.mockInput.pressArrow("up")
    app.mockInput.pressEnter()
    await app.waitForFrame((f) => requests.length > 0 && !f.includes("The warm colour"))
    expect(requests).toEqual([
      { messageID: "msg_b", mode, previous: [["Red"]], revision: { callID: "palette", answers: [["Blue"]] } },
    ])
  }, 20000)
}
