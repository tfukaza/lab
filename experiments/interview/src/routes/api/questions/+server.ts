import { json, type RequestHandler } from '@sveltejs/kit';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { InterviewQuestion } from '$lib/interview';

const questionsRoot = join(process.cwd(), 'content', 'questions');

export const GET: RequestHandler = async () => {
  const questions = await readQuestions();
  return json({
    questions: questions.sort((left, right) => left.level - right.level)
  });
};

async function readQuestions(): Promise<InterviewQuestion[]> {
  const categories = await readdir(questionsRoot, { withFileTypes: true }).catch(() => []);
  const questions: InterviewQuestion[] = [];

  for (const category of categories) {
    if (!category.isDirectory()) continue;
    const categoryPath = join(questionsRoot, category.name);
    const levels = await readdir(categoryPath, { withFileTypes: true }).catch(() => []);

    for (const level of levels) {
      if (!level.isDirectory()) continue;
      const questionPath = join(categoryPath, level.name, 'question.json');
      const contents = await readFile(questionPath, 'utf8').catch(() => '');
      if (!contents) continue;
      questions.push(JSON.parse(contents) as InterviewQuestion);
    }
  }

  return questions;
}
