export interface ConfluenceClient { get<T>(path: string): Promise<T> }

import { confluenceRequest } from './jira';
export const confluenceAsApp: ConfluenceClient = { get: (p) => confluenceRequest('confluence', 'app', 'GET', p) as never };
export const confluenceAsUser = (): ConfluenceClient => ({ get: (p) => confluenceRequest('confluence', 'user', 'GET', p) as never });
