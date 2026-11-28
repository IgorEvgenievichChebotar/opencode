export * as Question from "./question.js"

import { Schema } from "effect"
import { optional } from "./schema.js"

const Option = Schema.Struct({
  label: Schema.String.annotate({ description: "Display text (1-5 words, concise)" }),
  description: Schema.String.annotate({ description: "Explanation of choice" }),
})

const base = {
  question: Schema.String.annotate({ description: "Complete question" }),
  header: Schema.String.annotate({ description: "Very short label (max 30 chars)" }),
  options: Schema.Array(Option).annotate({ description: "Available choices" }),
  multiple: Schema.Boolean.pipe(optional).annotate({ description: "Allow selecting multiple choices" }),
}

export const Prompt = Schema.Struct(base).annotate({ identifier: "Question.Prompt" })
export interface Prompt extends Schema.Schema.Type<typeof Prompt> {}

export const Answer = Schema.Array(Schema.String).annotate({ identifier: "Question.Answer" })
export type Answer = typeof Answer.Type

export const Revision = Schema.Struct({
  callID: Schema.String,
  answers: Schema.Array(Answer),
}).annotate({ identifier: "Question.Revision" })
export type Revision = typeof Revision.Type

const input = Schema.is(Schema.Struct({ questions: Schema.NonEmptyArray(Prompt) }))
const output = Schema.is(Schema.Struct({ answers: Schema.Array(Answer) }))

export function answered(part: { name: string; state: { status: string; input: unknown; metadata?: unknown } }) {
  const state = part.state
  if (part.name !== "question" || state.status !== "completed" || !input(state.input) || !output(state.metadata)) return
  return { questions: state.input.questions, answers: state.metadata.answers }
}

export function toField(question: Prompt, index: number, answer?: Answer) {
  const field = {
    key: `q${index}`,
    title: question.header,
    description: question.question,
    options: question.options.map((option) => ({ ...option, value: option.label })),
    custom: true,
  }
  return question.multiple
    ? { ...field, type: "multiselect" as const, default: answer ? [...answer] : undefined }
    : { ...field, type: "string" as const, default: answer?.[0] }
}

export const toModelContent = (questions: ReadonlyArray<Prompt>, answers: ReadonlyArray<Answer>) => {
  const formatted = questions
    .map(
      (question, index) =>
        `"${question.question}"="${answers[index]?.length ? answers[index].join(", ") : "Unanswered"}"`,
    )
    .join(", ")
  return `User has answered your questions: ${formatted}. You can now continue with the user's answers in mind.`
}
