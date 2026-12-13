import { registerProvisionsOrdinaryAgentPreCases } from './haus-agents-provisions-ordinary-agent-pre-cases.ts';
import { registerReleasesRetiredAgentHandleCases } from './haus-agents-releases-retired-agent-handle-cases.ts';
import { registerRetiresAgentImmediatelyPreservesCases } from './haus-agents-retires-agent-immediately-preserves-cases.ts';
import { registerSavesDesiredConfigTheCases } from './haus-agents-saves-desired-config-the-cases.ts';
import { registerSuiteLifecycle } from './haus-agents.fixture.ts';

registerSuiteLifecycle();
registerProvisionsOrdinaryAgentPreCases();
registerSavesDesiredConfigTheCases();
registerRetiresAgentImmediatelyPreservesCases();
registerReleasesRetiredAgentHandleCases();
