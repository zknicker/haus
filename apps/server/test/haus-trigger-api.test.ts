import { registerAnchorsHumanCreatedTriggerCases } from './haus-trigger-api-anchors-human-created-trigger-cases.ts';
import { registerEveryAgentItsOwnCases } from './haus-trigger-api-every-agent-its-own-cases.ts';
import { registerSuiteLifecycle } from './haus-trigger-api.fixture.ts';

registerSuiteLifecycle();
registerEveryAgentItsOwnCases();
registerAnchorsHumanCreatedTriggerCases();
