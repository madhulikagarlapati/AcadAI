export const ACADEMIC_QUESTIONS = [
  { id: "q1", category: "Attendance", text: "What is the minimum attendance required?" },
  {
    id: "q2",
    category: "Attendance",
    text: "What happens if my attendance is 78% due to a medical emergency?",
  },
  { id: "q3", category: "Exams", text: "What are the passing requirements?" },
  { id: "q4", category: "Grading", text: "How does the grading system work?" },
  { id: "q5", category: "Degrees", text: "What is the eligibility for distinction?" },
  { id: "q6", category: "Exams", text: "Can I apply for betterment examinations?" },
  { id: "q7", category: "Credits", text: "What are the credit requirements?" },
  {
    id: "q8",
    category: "Degrees",
    text: "What is the difference between a minor and a double major?",
  },
  {
    id: "q9",
    category: "Integrity",
    text: "What are the penalties for copying or impersonation?",
  },
  { id: "q10", category: "Transfer", text: "Is branch change permitted?" },
];

export const FOLLOW_UP_SUGGESTIONS = {
  attendance: [
    "What is the attendance waiver rule for 9.0+ CGPA students?",
    "How is compensatory extra attendance calculated?",
    "What happens if attendance falls below 75%?",
  ],
  grading: [
    "When is relative grading applied?",
    "What is the eligibility for First Class with Distinction?",
    "Are betterment grades counted for Gold/Silver medals?",
  ],
  exams: [
    "Can I apply for revaluation of a lab exam?",
    "What is the remedial exam eligibility rule?",
    "When are supplementary exams conducted?",
  ],
  degrees: [
    "What are the requirements for an Honors degree?",
    "How does the Multiple Entry and Exit System work?",
    "How many credits can I transfer via MOOCs?",
  ],
  default: [
    "What is the minimum attendance required?",
    "How does the grading system work?",
    "What is the eligibility for distinction?",
  ],
};

export const OUT_OF_SCOPE_EXAMPLES = [
  "What are the B.Tech tuition fees per semester?",
  "Who won the 2022 FIFA World Cup?",
];

export function getFollowUpsForQuery(question = "") {
  const q = question.toLowerCase();
  if (q.includes("attend") || q.includes("medical") || q.includes("condon")) {
    return FOLLOW_UP_SUGGESTIONS.attendance;
  }
  if (q.includes("grad") || q.includes("cgpa") || q.includes("distinct") || q.includes("medal")) {
    return FOLLOW_UP_SUGGESTIONS.grading;
  }
  if (q.includes("exam") || q.includes("pass") || q.includes("better") || q.includes("suppl")) {
    return FOLLOW_UP_SUGGESTIONS.exams;
  }
  if (q.includes("minor") || q.includes("major") || q.includes("credit") || q.includes("honor")) {
    return FOLLOW_UP_SUGGESTIONS.degrees;
  }
  return FOLLOW_UP_SUGGESTIONS.default;
}
