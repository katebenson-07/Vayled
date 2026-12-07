import { QuestionnaireQuestion } from "@/lib/types";

/** Starter questionnaire seeded for every studio. Edit or replace it in Settings. */
export const DEFAULT_QUESTIONNAIRE = {
  name: "Preview questionnaire",
  intro:
    "A few quick questions so I can make your preview as helpful as possible. There are no wrong answers. Skip anything that doesn't apply.",
  questions: [
    { id: "q1", type: "long", label: "How do you want to feel on your wedding day?", required: false },
    { id: "q2", type: "long", label: "Describe your dress (neckline, style, color).", required: false },
    { id: "q3", type: "choice", label: "How do you plan to wear your hair?", options: ["Up", "Down", "Half up", "Not sure yet"], required: false },
    { id: "q4", type: "short", label: "Will you wear a veil or hair accessories? Describe them.", required: false },
    { id: "q5", type: "multi", label: "Which makeup looks do you love?", options: ["Natural and glowy", "Soft glam", "Full glam", "Classic and timeless", "Bold lip", "Bold eye"], required: false },
    { id: "q6", type: "long", label: "Do you have inspiration photos? Add links or describe what you like about them.", required: false },
    { id: "q7", type: "yesno", label: "Do you wear lashes?", required: false },
    { id: "q8", type: "long", label: "Any allergies, skin sensitivities or products I should avoid?", required: false },
    { id: "q9", type: "long", label: "Is there anything you dislike or never want, from past hair or makeup experiences?", required: false },
    { id: "q10", type: "short", label: "What time is your ceremony, and what time do you need to be ready?", required: false },
  ] as QuestionnaireQuestion[],
};
