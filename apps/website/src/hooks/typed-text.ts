import {
    forgetArtifactTextDrafts,
    hasArtifactTextDrafts,
} from '../features/artifacts/artifact-text-drafts.ts';
import { forgetChatDrafts, hasChatDrafts } from '../features/servers/chat/chat-draft-store.ts';
import { forgetFieldDrafts, hasFieldDrafts } from './field-drafts.ts';
import { forgetPaneEditorDrafts, hasPaneEditorDrafts } from './pane/pane-editor-drafts.ts';

export function hasTypedText() {
    return hasChatDrafts() || hasPaneEditorDrafts() || hasArtifactTextDrafts() || hasFieldDrafts();
}

export function forgetTypedText() {
    forgetChatDrafts();
    forgetPaneEditorDrafts();
    forgetArtifactTextDrafts();
    forgetFieldDrafts();
}
