import type { PracticeQuestion } from '@quizom/shared';

export interface ServerQuestionRecord extends PracticeQuestion {
  correctOptionId: string;
  explanation: string;
  published: boolean;
}

export function stripAnswerFields(q: ServerQuestionRecord): PracticeQuestion {
  const { correctOptionId: _c, explanation: _e, published: _p, ...publicQuestion } = q;
  return publicQuestion;
}
