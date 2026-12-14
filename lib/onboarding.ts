// Student onboarding questions, rules and picks.
// Plain data only (staff-editable JSON shape): no functions in rules, no AI.
// A rule matches when every condition's question has been answered with one
// of the listed values. Rules may only reference earlier questions.

export interface RuleCondition {
  questionId: string;
  in: string[];
}

export type ShowIf = RuleCondition | RuleCondition[];

export interface Question {
  id: string;
  text: string;
  options: string[];
  showIf?: ShowIf;
}

export interface ContentItem {
  id: string;
  title: string;
  showIf?: ShowIf;
}

export interface QuestionSet {
  questions: Question[];
  contentItems: ContentItem[];
}

export type Answers = Record<string, string>;

const CLASS_9_AND_ABOVE = ["Class 9", "Class 10", "Class 11", "Class 12"];

export const questions: Question[] = [
  {
    id: "class",
    text: "Which class are you in?",
    options: ["Class 7", "Class 8", "Class 9", "Class 10", "Class 11", "Class 12"],
  },
  {
    id: "examIntent",
    text: "Are you preparing for a competitive exam?",
    options: ["Yes", "No", "Not sure yet"],
    showIf: { questionId: "class", in: CLASS_9_AND_ABOVE },
  },
  {
    id: "exam",
    text: "Which exam?",
    options: ["JEE", "NEET", "CUET", "Other"],
    showIf: { questionId: "examIntent", in: ["Yes"] },
  },
  {
    id: "soldSomething",
    text: "Have you ever sold something you made?",
    options: ["Yes", "No"],
  },
  {
    id: "help",
    text: "What do you want help with most?",
    options: ["Study habits", "Starting a business", "Health", "Confidence"],
  },
];

export const contentItems: ContentItem[] = [
  {
    id: "basics",
    title: "Strong basics, step by step",
    showIf: { questionId: "class", in: ["Class 7", "Class 8"] },
  },
  {
    id: "jee",
    title: "Your JEE starter plan",
    showIf: { questionId: "exam", in: ["JEE"] },
  },
  {
    id: "neet",
    title: "Your NEET starter plan",
    showIf: { questionId: "exam", in: ["NEET"] },
  },
  {
    id: "cuet",
    title: "Your CUET starter plan",
    showIf: { questionId: "exam", in: ["CUET"] },
  },
  {
    id: "other-exam",
    title: "A simple plan for your exam",
    showIf: { questionId: "exam", in: ["Other"] },
  },
  {
    id: "study-habits",
    title: "Build a daily study routine",
    showIf: { questionId: "help", in: ["Study habits"] },
  },
  {
    id: "starting-business",
    title: "Start small: make and sell one thing",
    showIf: { questionId: "help", in: ["Starting a business"] },
  },
  {
    id: "business-growth",
    title: "Turn what you sell into a small business plan",
    showIf: { questionId: "soldSomething", in: ["Yes"] },
  },
  {
    id: "health",
    title: "Sleep better, move more, eat well",
    showIf: { questionId: "help", in: ["Health"] },
  },
  {
    id: "confidence",
    title: "Build confidence, one small win at a time",
    showIf: { questionId: "help", in: ["Confidence"] },
  },
];

const DEFAULT_SET: QuestionSet = { questions, contentItems };

export function matchesRule(showIf: ShowIf | undefined, answers: Answers): boolean {
  if (!showIf) return true;
  const conditions = Array.isArray(showIf) ? showIf : [showIf];
  return conditions.every(
    (condition) =>
      answers[condition.questionId] !== undefined &&
      condition.in.includes(answers[condition.questionId]),
  );
}

/** Questions whose rule matches the given answers, in display order. */
export function visibleQuestions(answers: Answers, set = DEFAULT_SET): Question[] {
  return set.questions.filter((question) => matchesRule(question.showIf, answers));
}

/**
 * Drop saved answers that no longer apply (e.g. the exam answer after
 * changing "competitive exam?" to "No", or exam intent after moving to
 * Class 7). Conditions are checked against the answers kept so far, in
 * question order, so a dropped parent also drops its dependents.
 */
export function pruneAnswers(answers: Answers, set = DEFAULT_SET): Answers {
  const kept: Answers = {};
  for (const question of set.questions) {
    if (
      answers[question.id] !== undefined &&
      matchesRule(question.showIf, kept)
    ) {
      kept[question.id] = answers[question.id];
    }
  }
  return kept;
}

/** First visible question with no answer yet, or undefined when finished. */
export function nextQuestion(answers: Answers, set = DEFAULT_SET): Question | undefined {
  const pruned = pruneAnswers(answers, set);
  return visibleQuestions(pruned, set).find(
    (question) => pruned[question.id] === undefined,
  );
}

/** Record one answer and drop anything that no longer applies. */
export function answerQuestion(
  answers: Answers,
  questionId: string,
  value: string,
  set = DEFAULT_SET,
): Answers {
  return pruneAnswers({ ...answers, [questionId]: value }, set);
}

export function isComplete(answers: Answers, set = DEFAULT_SET): boolean {
  return nextQuestion(answers, set) === undefined;
}

/** 0–100 based on visible questions only, because rules can skip some. */
export function progressFor(answers: Answers, set = DEFAULT_SET): number {
  const pruned = pruneAnswers(answers, set);
  const visible = visibleQuestions(pruned, set);
  if (visible.length === 0) return 100;
  const answered = visible.filter(
    (question) => pruned[question.id] !== undefined,
  ).length;
  return Math.round((answered / visible.length) * 100);
}

/** "Picked for you" / "For you" items matching the student's answers. */
export function contentFor(answers: Answers, set = DEFAULT_SET): ContentItem[] {
  const pruned = pruneAnswers(answers, set);
  return set.contentItems.filter((item) => matchesRule(item.showIf, pruned));
}

export const conditionsOf = (showIf?: ShowIf): RuleCondition[] =>
  !showIf ? [] : Array.isArray(showIf) ? showIf : [showIf];

/** Plain-English problems, so staff can fix a broken question set before it reaches a student. */
export function problems(set: QuestionSet): string[] {
  const out: string[] = [];
  const above = new Map<string, Question>();
  const checkRule = (label: string, showIf?: ShowIf) => {
    for (const rule of conditionsOf(showIf)) {
      const source = above.get(rule.questionId);
      if (!source) {
        out.push(`${label}: the rule must point to a question above it.`);
        continue;
      }
      if (!rule.in.length) out.push(`${label}: choose at least one answer for the rule.`);
      for (const value of rule.in) {
        if (!source.options.includes(value)) out.push(`${label}: "${value}" is not an answer to "${source.text}".`);
      }
    }
  };
  if (!set.questions.length) out.push("Add at least one question.");
  set.questions.forEach((question, index) => {
    const label = `Question ${index + 1}`;
    if (!question.id || above.has(question.id)) out.push(`${label}: the ID is missing or used twice.`);
    if (!question.text.trim()) out.push(`${label}: write the question.`);
    if (question.options.length < 2 || question.options.some((option) => !option.trim()) || new Set(question.options).size !== question.options.length) {
      out.push(`${label}: give at least two different answers.`);
    }
    checkRule(label, question.showIf);
    above.set(question.id, question);
  });
  set.contentItems.forEach((item, index) => {
    if (!item.title.trim()) out.push(`Content ${index + 1}: add a title.`);
    checkRule(`Content ${index + 1}`, item.showIf);
  });
  return out;
}
