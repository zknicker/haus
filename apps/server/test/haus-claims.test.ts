import { registerHumanNeverClaimAssigneeCases } from './haus-claims-human-never-claim-assignee-cases.ts';
import { registerMapsCaseInsensitiveTaskCases } from './haus-claims-maps-case-insensitive-task-cases.ts';
import { registerPromotesOneCanonicalServerCases } from './haus-claims-promotes-one-canonical-server-cases.ts';
import { registerRejectsAssigningRetiredAgentCases } from './haus-claims-rejects-assigning-retired-agent-cases.ts';
import { registerSuiteLifecycle } from './haus-claims.fixture.ts';

registerSuiteLifecycle();
registerPromotesOneCanonicalServerCases();
registerHumanNeverClaimAssigneeCases();
registerMapsCaseInsensitiveTaskCases();
registerRejectsAssigningRetiredAgentCases();
