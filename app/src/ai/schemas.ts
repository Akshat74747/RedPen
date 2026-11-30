import type { JsonSchema } from '../core/validate';
import { MODEL_RESULTS, SKILLS } from '../core/skills';
import { BLOOM } from '../core/types';

export { MODEL_RESULTS, SKILLS };

export const transcribeSchema: JsonSchema = {
  type: 'object',
  properties: { lines: { type: 'array', items: { type: 'string' } } },
  required: ['lines'],
};

export const classifySchema: JsonSchema = {
  type: 'object',
  properties: {
    results: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          pointId: { type: 'string' },
          result: { type: 'string', enum: MODEL_RESULTS },
          mixupId: { type: 'string' },
          evidence: { type: 'string' },
        },
        required: ['pointId', 'result'],
      },
    },
  },
  required: ['results'],
};

/**
 * Per-answer classification schema: exactly one result per marking point, ids limited to p1..pn.
 * Measured: without the item count, Gemini Nano returned a single result per answer (first point only).
 */
export function classifySchemaFor(pointCount: number): JsonSchema {
  const ids = Array.from({ length: pointCount }, (_, i) => `p${i + 1}`);
  return {
    type: 'object',
    properties: {
      results: {
        type: 'array',
        minItems: pointCount,
        maxItems: pointCount,
        items: {
          type: 'object',
          // Order matters for constrained decoding: quote the student first, then judge.
          // Measured: with evidence optional and last, Nano often answered got/partial with no quote.
          properties: {
            pointId: { type: 'string', enum: ids },
            evidence: { type: 'string', description: 'exact words copied from the student answer, or empty if none' },
            result: { type: 'string', enum: MODEL_RESULTS },
            mixupId: { type: 'string' },
          },
          required: ['pointId', 'evidence', 'result'],
        },
      },
    },
    required: ['results'],
  };
}

/** One marking point, checked on its own (on-device friendly): quote first, then judge. */
export function checkPointSchema(mixupCount: number): JsonSchema {
  return {
    type: 'object',
    properties: {
      evidence: { type: 'string', description: 'exact words copied from the student answer, or empty' },
      result: { type: 'string', enum: MODEL_RESULTS.filter((r) => r !== 'calc_slip' && (mixupCount > 0 || r !== 'mixup')) },
      ...(mixupCount > 0 ? { mixupId: { type: 'string', enum: Array.from({ length: mixupCount }, (_, i) => `m${i + 1}`).concat(['none']) } } : {}),
    },
    required: ['evidence', 'result'],
  };
}

export const schemeSchema: JsonSchema = {
  type: 'object',
  properties: {
    questions: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          qNo: { type: 'string' },
          question: { type: 'string' },
          maxMarks: { type: 'number' },
          answerKey: { type: 'string' },
          points: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                text: { type: 'string' },
                marks: { type: 'number' },
                conceptName: { type: 'string' },
                skill: { type: 'string', enum: SKILLS },
                lookFor: { type: 'array', items: { type: 'string' }, minItems: 2, maxItems: 4 },
                mixups: { type: 'array', items: { type: 'string' }, maxItems: 3 },
              },
              required: ['text', 'marks', 'conceptName', 'skill', 'lookFor', 'mixups'],
            },
          },
        },
        required: ['qNo', 'question', 'maxMarks', 'answerKey', 'points'],
      },
    },
  },
  required: ['questions'],
};

export const reteachSchema: JsonSchema = {
  type: 'object',
  properties: {
    activityTitle: { type: 'string' },
    activitySteps: { type: 'array', items: { type: 'string' } },
    minutes: { type: 'integer' },
    practice: {
      type: 'array',
      items: {
        type: 'object',
        properties: { question: { type: 'string' }, answer: { type: 'string' } },
        required: ['question', 'answer'],
      },
    },
  },
  required: ['activityTitle', 'activitySteps', 'minutes', 'practice'],
};

export const feedbackSchema: JsonSchema = {
  type: 'object',
  properties: { note: { type: 'string' } },
  required: ['note'],
};

export const detailSchema: JsonSchema = {
  type: 'object',
  properties: {
    solution: { type: 'array', items: { type: 'string' }, minItems: 2, maxItems: 10 },
    markingNotes: { type: 'string' },
    topic: { type: 'string' },
    bloom: { type: 'string', enum: BLOOM },
    figureTitle: { type: 'string' },
    figureSvg: { type: 'string' },
  },
  required: ['solution', 'markingNotes', 'topic', 'bloom', 'figureTitle', 'figureSvg'],
};

export const figureSchema: JsonSchema = {
  type: 'object',
  properties: { figureTitle: { type: 'string' }, figureSvg: { type: 'string' } },
  required: ['figureTitle', 'figureSvg'],
};

// Measured: nested min/max item bounds and enums made the cloud reject this schema ("too many states
// for serving"). Keep it flat; counts and Bloom labels are normalised in code (normalizePlan).
const strArr: JsonSchema = { type: 'array', items: { type: 'string' } };

export const lessonPlanSchema: JsonSchema = {
  type: 'object',
  properties: {
    title: { type: 'string' },
    topic: { type: 'string' },
    book: { type: 'string' },
    chapters: strArr,
    periods: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          concept: { type: 'string' },
          objectives: strArr,
          outcomes: {
            type: 'array',
            items: { type: 'object', properties: { text: { type: 'string' }, bloom: { type: 'string' } }, required: ['text', 'bloom'] },
          },
          process: {
            type: 'object',
            properties: {
              engage: { type: 'string' },
              explore: { type: 'string' },
              explain: { type: 'string' },
              elaborate: { type: 'string' },
              evaluate: { type: 'string' },
            },
            required: ['engage', 'explore', 'explain', 'elaborate', 'evaluate'],
          },
          assessment: strArr,
          resources: strArr,
          skills: {
            type: 'array',
            items: { type: 'object', properties: { skill: { type: 'string' }, text: { type: 'string' } }, required: ['skill', 'text'] },
          },
        },
        required: ['concept', 'objectives', 'outcomes', 'process', 'assessment', 'resources', 'skills'],
      },
    },
    practice: {
      type: 'array',
      items: { type: 'object', properties: { question: { type: 'string' }, answer: { type: 'string' } }, required: ['question', 'answer'] },
    },
  },
  required: ['title', 'topic', 'book', 'chapters', 'periods', 'practice'],
};

export const studentSummarySchema: JsonSchema = {
  type: 'object',
  properties: { summary: { type: 'string' }, nextSteps: { type: 'array', items: { type: 'string' } } },
  required: ['summary', 'nextSteps'],
};

/** One note per lost point (exact count, like classification), then an overall sentence. */
export function sheetFeedbackSchema(n: number): JsonSchema {
  return {
    type: 'object',
    properties: {
      notes: {
        type: 'array',
        minItems: n,
        maxItems: n,
        items: {
          type: 'object',
          properties: { studentWrote: { type: 'string' }, correction: { type: 'string' }, why: { type: 'string' } },
          required: ['studentWrote', 'correction', 'why'],
        },
      },
      overall: { type: 'string' },
    },
    required: ['notes', 'overall'],
  };
}
