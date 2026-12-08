import { parseHausRichReferences, parseTaskReferenceTarget } from '@haus/api';
import { isProtectedRange, readCodeRanges } from '../chats/bare-reference-tokens.ts';

export interface TaskReferenceCandidate {
    start: number;
    taskId: string;
    text: string;
}

export function readTaskReferenceCandidates(content: string): TaskReferenceCandidate[] {
    const code = readCodeRanges(content);
    return parseHausRichReferences(content).flatMap((reference) => {
        if (reference.kind !== 'task' || isProtectedRange(code, reference.start, reference.end)) {
            return [];
        }
        const taskId = parseTaskReferenceTarget(reference.id);
        return taskId ? [{ start: reference.start, taskId, text: reference.text }] : [];
    });
}
