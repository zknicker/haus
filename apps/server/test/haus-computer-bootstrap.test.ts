import { registerCompatibleComputerReportBecomesCases } from './haus-computer-bootstrap-compatible-computer-report-becomes-cases.ts';
import { registerCredentialValidationIdentifiesAttachmentCases } from './haus-computer-bootstrap-credential-validation-identifies-attachment-cases.ts';
import { registerSuiteLifecycle } from './haus-computer-bootstrap.fixture.ts';

registerSuiteLifecycle();
registerCredentialValidationIdentifiesAttachmentCases();
registerCompatibleComputerReportBecomesCases();
