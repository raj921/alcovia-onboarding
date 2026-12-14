import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  answerQuestion,
  contentFor,
  isComplete,
  nextQuestion,
  pruneAnswers,
  visibleQuestions,
} from "./onboarding.ts";

const EXAM_CONTENT = ["jee", "neet", "cuet", "other-exam"];

function answerAllInOrder(answers, choose) {
  let current = answers;
  for (;;) {
    const question = nextQuestion(current);
    if (!question) return current;
    current = answerQuestion(current, question.id, choose(question));
  }
}

describe("onboarding rules", () => {
  it("'No' to the exam question never shows the exam question or exam content", () => {
    const answers = answerAllInOrder({}, (q) => {
      if (q.id === "class") return "Class 10";
      if (q.id === "examIntent") return "No";
      return q.options[0];
    });
    assert.equal(answers.examIntent, "No");
    assert.equal(answers.exam, undefined);
    assert.ok(!visibleQuestions(answers).some((q) => q.id === "exam"));
    assert.ok(
      contentFor(answers).every((item) => !EXAM_CONTENT.includes(item.id)),
    );
  });

  it("'Not sure yet' also never shows the exam question or exam content", () => {
    const answers = answerAllInOrder({}, (q) => {
      if (q.id === "class") return "Class 9";
      if (q.id === "examIntent") return "Not sure yet";
      return q.options[0];
    });
    assert.equal(answers.exam, undefined);
    assert.ok(
      contentFor(answers).every((item) => !EXAM_CONTENT.includes(item.id)),
    );
  });

  it("'Yes' then 'JEE', then back to 'No' removes the JEE answer and content", () => {
    let answers = answerQuestion({}, "class", "Class 11");
    answers = answerQuestion(answers, "examIntent", "Yes");
    answers = answerQuestion(answers, "exam", "JEE");
    assert.ok(contentFor(answers).some((item) => item.id === "jee"));

    answers = answerQuestion(answers, "examIntent", "No");
    assert.equal(answers.exam, undefined);
    assert.ok(!visibleQuestions(answers).some((q) => q.id === "exam"));
    assert.ok(contentFor(answers).every((item) => item.id !== "jee"));
  });

  it("a Class 7 student never sees question 2 (or the exam question)", () => {
    const seen = new Set();
    const walk = (answers) => {
      for (const q of visibleQuestions(pruneAnswers(answers))) seen.add(q.id);
      const question = nextQuestion(answers);
      if (!question) return;
      for (const option of question.options) {
        walk(answerQuestion(answers, question.id, option));
      }
    };
    walk({ class: "Class 7" });
    assert.ok(!seen.has("examIntent"));
    assert.ok(!seen.has("exam"));
  });

  it("changing class down to Class 7 drops exam intent and exam answers", () => {
    let answers = answerQuestion({}, "class", "Class 12");
    answers = answerQuestion(answers, "examIntent", "Yes");
    answers = answerQuestion(answers, "exam", "NEET");
    answers = answerQuestion(answers, "class", "Class 7");
    assert.equal(answers.examIntent, undefined);
    assert.equal(answers.exam, undefined);
  });

  it("every possible set of answers reaches the finish screen", () => {
    let paths = 0;
    const walk = (answers) => {
      const question = nextQuestion(answers);
      if (!question) {
        paths += 1;
        assert.ok(isComplete(answers));
        assert.ok(
          contentFor(answers).length > 0,
          `no picks for answers ${JSON.stringify(answers)}`,
        );
        assert.ok(
          visibleQuestions(answers).every(
            (q) => answers[q.id] !== undefined,
          ),
        );
        return;
      }
      for (const option of question.options) {
        walk(answerQuestion(answers, question.id, option));
      }
    };
    walk({});
    assert.ok(paths > 100, `expected many paths, walked ${paths}`);
  });
});
