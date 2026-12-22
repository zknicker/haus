import type {
    PullRequestCheck,
    PullRequestComment,
    PullRequestFile,
    PullRequestPerson,
    PullRequestReading,
} from '@haus/api';
import type { GithubPullRequestPage } from './pull-request-page-github.ts';
import type {
    PageCheckRun,
    PageFile,
    PagePerson,
    PageReview,
    PageStatus,
} from './pull-request-page-schemas.ts';
import {
    failingConclusions,
    pullRequestState,
    rollupChecks,
    rollupReview,
    settledAt,
} from './pull-request-read.ts';

const longestPatch = 200_000;
const checkOrder: PullRequestCheck['state'][] = ['failing', 'pending', 'passing', 'skipped'];
const skippedConclusions = new Set(['neutral', 'skipped', 'stale']);

export function pageReading(
    source: { number: number; repository: string },
    read: GithubPullRequestPage,
    now: Date
) {
    const { pull } = read;
    return {
        additions: pull.additions,
        changedFiles: pull.changed_files,
        checks: checksRollup(read),
        deletions: pull.deletions,
        headSha: pull.head.sha,
        number: source.number,
        observedAt: now.toISOString(),
        repository: source.repository,
        review: rollupReview(read.reviews),
        settledAt: settledAt(pull)?.toISOString() ?? null,
        source: 'github',
        state: pullRequestState(pull),
        title: pull.title,
        url: `https://github.com/${source.repository}/pull/${source.number}`,
    } satisfies PullRequestReading;
}

export function pageChecks({ checkRuns, statuses }: GithubPullRequestPage) {
    return [...checkRuns.map(checkOfRun), ...statuses.map(checkOfStatus)].sort(
        (left, right) =>
            checkOrder.indexOf(left.state) - checkOrder.indexOf(right.state) ||
            left.name.localeCompare(right.name)
    );
}

export function pageComments(read: GithubPullRequestPage) {
    const resolved = new Set(
        read.reviewThreads
            .filter((thread) => thread.isResolved)
            .map((thread) => thread.comments.nodes[0]?.databaseId)
    );
    const comments: PullRequestComment[] = [
        ...read.issueComments.map((comment) => ({
            ...wholeComment,
            author: pagePerson(comment.user),
            bodyHtml: comment.body_html ?? '',
            createdAt: isoDate(comment.created_at),
            id: `comment-${comment.id}`,
            url: comment.html_url,
        })),
        ...read.lineComments.map((comment) => ({
            author: pagePerson(comment.user),
            bodyHtml: comment.body_html ?? '',
            createdAt: isoDate(comment.created_at),
            id: `line-${comment.id}`,
            kind: 'line' as const,
            line: comment.line ?? comment.original_line ?? null,
            path: comment.path,
            resolved: resolved.has(comment.in_reply_to_id ?? comment.id),
            url: comment.html_url,
        })),
        ...read.reviews.flatMap(commentsOfReview),
    ];
    return comments.sort((left, right) => left.createdAt.localeCompare(right.createdAt));
}

export function pageFile(file: PageFile) {
    return {
        additions: file.additions,
        deletions: file.deletions,
        patch: file.patch && file.patch.length <= longestPatch ? file.patch : null,
        path: file.filename,
        previousPath: file.previous_filename ?? null,
        status: fileStatus(file.status),
    } satisfies PullRequestFile;
}

export function pagePerson(person: PagePerson) {
    return (
        person ? { avatarUrl: webUrl(person.avatar_url), login: person.login } : null
    ) satisfies PullRequestPerson | null;
}

export function isoDate(value: string) {
    return new Date(value).toISOString();
}

export function webUrl(value: string | null | undefined) {
    const url = value ? URL.parse(value) : null;
    return url?.protocol === 'https:' || url?.protocol === 'http:' ? url.href : null;
}

function checksRollup({ checkRuns, missing, statuses }: GithubPullRequestPage) {
    const known = rollupChecks(checkRuns, statuses);
    return missing.includes('checks') && known !== 'failing' ? 'unknown' : known;
}

const wholeComment = { kind: 'comment', line: null, path: null, resolved: false } as const;

function commentsOfReview(review: PageReview) {
    const bodyHtml = review.body_html ?? '';
    const kind = reviewKind(review.state);
    if (!review.submitted_at || (kind === 'comment' && !bodyHtml)) {
        return [] satisfies PullRequestComment[];
    }
    return [
        {
            ...wholeComment,
            author: pagePerson(review.user),
            bodyHtml,
            createdAt: isoDate(review.submitted_at),
            id: `review-${review.id}`,
            kind,
            url: review.html_url,
        },
    ] satisfies PullRequestComment[];
}

function reviewKind(state: string) {
    if (state === 'APPROVED') {
        return 'approved' satisfies PullRequestComment['kind'];
    }
    return (
        state === 'CHANGES_REQUESTED' ? 'changes-requested' : 'comment'
    ) satisfies PullRequestComment['kind'];
}

function checkOfRun(run: PageCheckRun) {
    return {
        id: `run-${run.id}`,
        name: run.name,
        state: runState(run),
        summary: run.output?.title?.trim() || null,
        url: webUrl(run.html_url),
    } satisfies PullRequestCheck;
}

function checkOfStatus(status: PageStatus) {
    return {
        id: `status-${status.id}`,
        name: status.context,
        state: statusState(status.state),
        summary: status.description?.trim() || null,
        url: webUrl(status.target_url),
    } satisfies PullRequestCheck;
}

function runState({ conclusion, status }: PageCheckRun) {
    if (failingConclusions.has(conclusion ?? '')) {
        return 'failing' satisfies PullRequestCheck['state'];
    }
    if (status !== 'completed') {
        return 'pending' satisfies PullRequestCheck['state'];
    }
    return (
        skippedConclusions.has(conclusion ?? '') ? 'skipped' : 'passing'
    ) satisfies PullRequestCheck['state'];
}

function statusState(state: string) {
    if (state === 'failure' || state === 'error') {
        return 'failing' satisfies PullRequestCheck['state'];
    }
    return (state === 'pending' ? 'pending' : 'passing') satisfies PullRequestCheck['state'];
}

function fileStatus(status: string) {
    return (
        status === 'added' || status === 'removed' || status === 'renamed' ? status : 'changed'
    ) satisfies PullRequestFile['status'];
}
