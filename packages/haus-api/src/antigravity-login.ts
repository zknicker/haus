import * as z from 'zod';

const linkMax = 16_384;

/** Names one sign-in folder on the runner's disk, so it can only be a plain folder name. */
export const antigravityLoginIdSchema = z.string().regex(/^[\w-]{1,128}$/u);

/** Google's own CLI keeps the login on the runner. The Server knows only which folder holds it. */
export const antigravityLoginCredentialSchema = z
    .object({ kind: z.literal('antigravity-login'), loginId: antigravityLoginIdSchema })
    .strict();

export const googleSignInLinkSchema = z
    .string()
    .max(linkMax)
    .refine((link) => readGoogleSignInLink(link) !== null);

const signInAnswerSchema = z.string().min(1).max(linkMax).regex(/^\S+$/u);

/** What Google's CLI takes after its link: the code the page shows, or that page's address when it answers this link. Null for anything else. */
export function googleSignInAnswer(link: string, pasted: string) {
    const answer = pasted.trim();
    if (/^[\w./~-]{1,2048}$/u.test(answer)) {
        return answer;
    }
    const asked = readGoogleSignInLink(link);
    const page = signInAnswerSchema.safeParse(answer).success ? URL.parse(answer) : null;
    return asked &&
        page &&
        `${page.origin}${page.pathname}` === asked.redirectUri &&
        page.searchParams.get('state') === asked.state &&
        page.searchParams.get('code')
        ? answer
        : null;
}

function readGoogleSignInLink(link: string) {
    const url = /\s/u.test(link) ? null : URL.parse(link);
    const redirectUri = url?.searchParams.get('redirect_uri');
    const state = url?.searchParams.get('state');
    return url?.origin === 'https://accounts.google.com' &&
        url.pathname.startsWith('/o/oauth2/') &&
        !(url.username || url.password) &&
        redirectUri &&
        state
        ? { redirectUri, state }
        : null;
}

/** Server → runner: start Google's sign-in. Its folder is named for the sign-in, so a finished one is the login `signInId`. */
export const runnerAntigravityLoginStartFrameSchema = z
    .object({
        signInId: antigravityLoginIdSchema,
        type: z.literal('runner-antigravity-login-start'),
    })
    .strict();
export type RunnerAntigravityLoginStartFrame = z.infer<
    typeof runnerAntigravityLoginStartFrameSchema
>;

/** Server → runner: what the person pasted from Google's page. */
export const runnerAntigravityLoginCodeFrameSchema = z
    .object({
        code: signInAnswerSchema,
        signInId: antigravityLoginIdSchema,
        type: z.literal('runner-antigravity-login-code'),
    })
    .strict();
export type RunnerAntigravityLoginCodeFrame = z.infer<typeof runnerAntigravityLoginCodeFrameSchema>;

/**
 * Server → runner: every login a connection still names, on or off, on every Server, plus the
 * sign-ins still running. The runner deletes the folders it leaves out, so the Server sends nothing
 * when it cannot read them all.
 */
export const runnerAntigravityLoginsFrameSchema = z
    .object({
        loginIds: z.array(antigravityLoginIdSchema).max(1000),
        type: z.literal('runner-antigravity-logins'),
    })
    .strict();
export type RunnerAntigravityLoginsFrame = z.infer<typeof runnerAntigravityLoginsFrameSchema>;

/** Runner → Server: the Google page the person opens. */
export const runnerAntigravityLoginLinkFrameSchema = z
    .object({
        link: googleSignInLinkSchema,
        signInId: antigravityLoginIdSchema,
        type: z.literal('runner-antigravity-login-link'),
    })
    .strict();
export type RunnerAntigravityLoginLinkFrame = z.infer<typeof runnerAntigravityLoginLinkFrameSchema>;

/** Runner → Server: `connected` means the login is on the runner's disk. The Server cancels a sign-in it cannot store. */
export const runnerAntigravityLoginFinishedFrameSchema = z
    .object({
        result: z.discriminatedUnion('status', [
            z.object({ status: z.literal('connected') }).strict(),
            z
                .object({
                    detail: z.string().trim().min(1).max(500),
                    status: z.enum(['failed', 'cancelled']),
                })
                .strict(),
        ]),
        signInId: antigravityLoginIdSchema,
        type: z.literal('runner-antigravity-login-finished'),
    })
    .strict();
export type RunnerAntigravityLoginFinishedFrame = z.infer<
    typeof runnerAntigravityLoginFinishedFrameSchema
>;
