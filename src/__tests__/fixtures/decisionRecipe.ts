import { guideSection } from '@/lib/agent/tools/authoringGuide';

const WRITING = guideSection('writing');
const FROM = WRITING.indexOf('\n#### A decision\n');

/** The decision recipe in the authoring guide's writing section (#1626). */
export const DECISION = WRITING.slice(FROM, WRITING.indexOf('\n### ', FROM));

/** The markdown of its example notes: the one with a block to answer in, and the task list. */
export const decisionRecipes = () => [...DECISION.matchAll(/^````markdown\n([\s\S]*?)\n````$/gm)].map(([, markdown]) => markdown);
