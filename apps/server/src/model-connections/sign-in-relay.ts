import {
    googleSignInAnswer,
    type ModelSignInCodeInput,
    type ModelSignInStartInput,
    type ModelSignInTargetInput,
    type RunnerAntigravityLoginFinishedFrame,
    type RunnerAntigravityLoginLinkFrame,
    type RunnerSignInCodeFrame,
    type RunnerSignInFinishedFrame,
    type SignedInCredential,
} from '@haus/api';
import type { RunnerWire } from '../agent-delivery/loop-host.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import { modelConnectionsUpdatedTopic } from '../realtime/topics.ts';
import { type SecretsKey, SecretsKeyMissingError } from '../secrets/sealed-secret.ts';
import type { HausUser } from '../users/haus-user.ts';
import {
    ModelConnectionNotFoundError,
    ModelSignInCodeError,
    ModelSignInNotFoundError,
    RunnerNotConnectedError,
} from './model-connection-errors.ts';
import { ModelSignIns } from './model-sign-ins.ts';
import { requireConnectionsOwner } from './read-model-connections.ts';
import { replaceSignedInCredential, requireSignInTarget } from './replace-model-connection.ts';
import { insertSignedInConnection } from './write-model-connections.ts';

export type RunnerSignInFrame =
    | RunnerAntigravityLoginFinishedFrame
    | RunnerAntigravityLoginLinkFrame
    | RunnerSignInCodeFrame
    | RunnerSignInFinishedFrame;

export class SignInRelay {
    private readonly signIns = new ModelSignIns();

    constructor(
        private readonly db: HausDatabase,
        private readonly runner: RunnerWire,
        private readonly secretsKey: SecretsKey | null,
        private readonly connectionsChanged: (serverId: string) => Promise<void>
    ) {}

    async start(member: HausUser | null, input: ModelSignInStartInput) {
        await requireConnectionsOwner(this.db, member, input.serverId);
        if (!this.secretsKey) {
            throw new SecretsKeyMissingError();
        }
        const replaceConnectionId = input.replaceConnectionId ?? null;
        if (replaceConnectionId) {
            await requireSignInTarget(this.db, {
                connectionId: replaceConnectionId,
                provider: input.provider,
                serverId: input.serverId,
            });
        }
        this.sweep();
        if (!this.canStart(input.provider)) {
            throw new RunnerNotConnectedError();
        }
        const signIn = this.signIns.start(
            input.serverId,
            input.provider,
            input.label,
            replaceConnectionId
        );
        if (!this.sendStart(input, signIn.signInId)) {
            this.signIns.end(signIn.signInId, {
                detail: 'The runner disconnected.',
                status: 'failed',
            });
            throw new RunnerNotConnectedError();
        }
        modelConnectionsUpdatedTopic.announce({ serverId: input.serverId });
        return signIn;
    }

    async read(member: HausUser | null, input: ModelSignInTargetInput) {
        await requireConnectionsOwner(this.db, member, input.serverId);
        this.sweep();
        return this.find(input);
    }

    async submitCode(member: HausUser | null, input: ModelSignInCodeInput) {
        await requireConnectionsOwner(this.db, member, input.serverId);
        this.sweep();
        const signIn = this.find(input);
        if (signIn.state !== 'link') {
            return signIn;
        }
        const code = googleSignInAnswer(signIn.link, input.code);
        if (!code) {
            throw new ModelSignInCodeError();
        }
        const { signInId } = input;
        if (!this.runner.send({ code, signInId, type: 'runner-antigravity-login-code' })) {
            throw new RunnerNotConnectedError();
        }
        this.announce(this.signIns.checkCode(signInId));
        return this.find(input);
    }

    async cancel(member: HausUser | null, input: ModelSignInTargetInput) {
        await requireConnectionsOwner(this.db, member, input.serverId);
        this.sweep();
        const cancel = this.signIns.cancel(input.serverId, input.signInId);
        if (!cancel) {
            throw new ModelSignInNotFoundError();
        }
        if (cancel.changed) {
            this.stopOnRunner(input.signInId);
            modelConnectionsUpdatedTopic.announce({ serverId: input.serverId });
        }
        return cancel.result;
    }

    async ingest(frame: RunnerSignInFrame) {
        this.sweep();
        switch (frame.type) {
            case 'runner-sign-in-code':
                this.announce(this.signIns.showCode(frame));
                return;
            case 'runner-antigravity-login-link':
                this.announce(this.signIns.showLink(frame));
                return;
            case 'runner-sign-in-finished':
                if (frame.result.status === 'connected') {
                    const { credential } = frame.result;
                    await this.store(frame.signInId, { credential, kind: 'oauth' });
                } else {
                    this.announce(this.signIns.end(frame.signInId, frame.result));
                }
                return;
            case 'runner-antigravity-login-finished':
                if (frame.result.status !== 'connected') {
                    this.announce(this.signIns.end(frame.signInId, frame.result));
                } else if (
                    !(await this.store(frame.signInId, {
                        kind: 'antigravity-login',
                        loginId: frame.signInId,
                    }))
                ) {
                    this.stopOnRunner(frame.signInId);
                }
        }
    }

    runnerLost() {
        for (const { serverId } of this.signIns.failOnRunner(
            'The runner disconnected. Start the sign-in again.'
        )) {
            modelConnectionsUpdatedTopic.announce({ serverId });
        }
    }

    unfinishedIds() {
        return this.signIns.unfinishedIds();
    }

    private canStart(provider: ModelSignInStartInput['provider']) {
        return (
            this.runner.isOnline() &&
            (provider !== 'gemini' || this.runner.understands('antigravity-login'))
        );
    }

    private sendStart({ provider, serverId }: ModelSignInStartInput, signInId: string) {
        return provider === 'gemini'
            ? this.runner.send({ signInId, type: 'runner-antigravity-login-start' })
            : this.runner.send({ provider, serverId, signInId, type: 'runner-sign-in-start' });
    }

    private find(input: ModelSignInTargetInput) {
        const signIn = this.signIns.read(input.serverId, input.signInId);
        if (!signIn) {
            throw new ModelSignInNotFoundError();
        }
        return signIn;
    }

    private async store(signInId: string, credential: SignedInCredential) {
        const storing = this.signIns.beginStoring(signInId);
        if (!storing) {
            return false;
        }
        const { replaceConnectionId, serverId, view } = storing;
        modelConnectionsUpdatedTopic.announce({ serverId });
        try {
            let connectionId = replaceConnectionId;
            if (connectionId) {
                await replaceSignedInCredential(this.db, this.secretsKey, {
                    connectionId,
                    credential,
                    provider: view.provider,
                    serverId,
                });
            } else {
                connectionId = await insertSignedInConnection(this.db, this.secretsKey, {
                    credential,
                    label: view.label,
                    provider: view.provider,
                    serverId,
                });
            }
            this.signIns.settle(signInId, { connectionId });
        } catch (error) {
            console.error(`[haus] sign-in ${signInId} could not be stored`, error);
            this.signIns.settle(signInId, {
                detail:
                    error instanceof ModelConnectionNotFoundError
                        ? 'The connection was removed during sign-in.'
                        : 'The Server could not store this sign-in.',
            });
            modelConnectionsUpdatedTopic.announce({ serverId });
            return false;
        }
        await this.connectionsChanged(serverId);
        return true;
    }

    private sweep() {
        for (const { serverId, signInId } of this.signIns.sweep()) {
            this.stopOnRunner(signInId);
            modelConnectionsUpdatedTopic.announce({ serverId });
        }
    }

    private stopOnRunner(signInId: string) {
        this.runner.send({ signInId, type: 'runner-sign-in-cancel' });
    }

    private announce(serverId: string | null) {
        if (serverId) {
            modelConnectionsUpdatedTopic.announce({ serverId });
        }
    }
}
