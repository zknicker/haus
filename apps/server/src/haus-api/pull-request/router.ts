import { createRouter } from '../trpc.ts';
import { get } from './get.ts';
import { merge } from './merge.ts';

export const pullRequestRouter = createRouter({ get, merge });
