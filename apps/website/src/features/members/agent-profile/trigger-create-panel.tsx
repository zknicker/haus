import { type Agent, type Trigger, type TriggerKind, triggerTitleMaxLength } from '@haus/api';
import {
    Alert,
    Button,
    FieldError,
    Form,
    Input,
    Label,
    Drawer,
    TextArea,
    TextField,
} from '@heroui/react';
import * as React from 'react';
import { useRelativeNow } from '../../../components/time/relative-time.tsx';
import { useServerGithubInstallations } from '../../../hooks/github/use-server-github-installations.ts';
import { useTriggerCreate } from '../../../hooks/members/use-trigger-create.ts';
import { useProjects } from '../../../hooks/projects/use-projects.ts';
import { useFieldDraft } from '../../../hooks/use-field-draft.ts';
import { agentHomeProject } from '../../../lib/project-homes.ts';
import { useInlineFailure } from '../../../lib/use-inline-failure.ts';
import {
    canCreateTrigger,
    refusalText,
    triggerInstructionIssue,
    triggerKindOptions,
    triggerTitleIssue,
} from './agent-trigger-model.ts';
import { TriggerGithubFields } from './trigger-github-fields.tsx';
import {
    createGithubTriggerDraft,
    type GithubTriggerDraft,
    githubConfigFromDraft,
    githubInstallationOptions,
} from './trigger-github-model.ts';
import { TriggerKindPicker } from './trigger-kind-picker.tsx';
import type { TriggerMintedSecret } from './trigger-webhook-card.tsx';

const TRIGGER_CREATE_FORM_ID = 'trigger-create-form';

export function TriggerCreatePanel({
    agent,
    onCancel,
    onCreated,
    serverId,
}: {
    agent: Agent;
    onCancel: () => void;
    onCreated: (trigger: Trigger, secret: TriggerMintedSecret | null) => void;
    serverId: string;
}) {
    const create = useTriggerCreate(serverId, agent.id);
    const installations = useServerGithubInstallations(serverId);
    const projectId = agentHomeProject(useProjects(serverId).data ?? [], agent.id)?.chatId ?? null;
    const now = useRelativeNow(60_000);
    const options = installations.data
        ? githubInstallationOptions(installations.data, { now, projectId })
        : [];
    const { error, fail, reset } = useInlineFailure();
    const title = useFieldDraft(`agent:${agent.id}:newTrigger:title`, '');
    const instruction = useFieldDraft(`agent:${agent.id}:newTrigger:instruction`, '');
    const [kind, setKind] = React.useState<TriggerKind | null>(null);
    const [github, setGithub] = React.useState<GithubTriggerDraft | null>(null);

    const titleIssue = triggerTitleIssue(title.value);
    const instructionIssue = triggerInstructionIssue(instruction.value);
    const githubConfig =
        github &&
        options.some(
            (option) => option.installation.id === github.installationId && option.blocker === null
        )
            ? githubConfigFromDraft(github)
            : null;
    const canSubmit =
        canCreateTrigger({ instruction: instruction.value, kind, title: title.value }) &&
        (kind !== 'github' || githubConfig !== null) &&
        !create.isPending;

    const discard = () => {
        title.revert();
        instruction.revert();
    };
    const created = (trigger: Trigger, secret: TriggerMintedSecret | null) => {
        title.clearSent(title.value);
        instruction.clearSent(instruction.value);
        onCreated(trigger, secret);
    };

    const submit = () => {
        const text = instruction.value.trim();
        const shared = { title: title.value.trim(), ...(text ? { instruction: text } : {}) };
        reset();
        if (kind === 'github' && githubConfig) {
            create
                .createGithub({ ...shared, github: githubConfig })
                .then((trigger) => created(trigger, null), fail);
        } else if (kind === 'webhook') {
            create.create({ ...shared, kind }).then(
                (result) =>
                    created(result.trigger, {
                        curl: result.curl,
                        minted: 'created',
                        secret: result.secret,
                        triggerId: result.trigger.id,
                        url: result.url,
                    }),
                fail
            );
        }
    };

    return (
        <>
            <Drawer.Header>
                <Drawer.Heading>New trigger</Drawer.Heading>
                <p>Wake {agent.displayName} when something outside Haus happens.</p>
            </Drawer.Header>
            <Drawer.Body>
                <Form
                    className="grid gap-6"
                    id={TRIGGER_CREATE_FORM_ID}
                    onSubmit={(event) => {
                        event.preventDefault();
                        if (canSubmit) {
                            submit();
                        }
                    }}
                >
                    <TextField
                        fullWidth
                        isInvalid={Boolean(titleIssue)}
                        onChange={title.change}
                        value={title.value}
                        variant="secondary"
                    >
                        <Label>Name</Label>
                        <Input
                            autoFocus
                            maxLength={triggerTitleMaxLength}
                            placeholder="Deploy finished"
                        />
                        {titleIssue ? <FieldError>{titleIssue}</FieldError> : null}
                    </TextField>
                    <TextField
                        fullWidth
                        isInvalid={Boolean(instructionIssue)}
                        onChange={instruction.change}
                        value={instruction.value}
                        variant="secondary"
                    >
                        <Label>Instruction</Label>
                        <TextArea
                            placeholder={`What should ${agent.displayName} do each time it fires?`}
                            rows={4}
                        />
                        {instructionIssue ? <FieldError>{instructionIssue}</FieldError> : null}
                    </TextField>
                    <TriggerKindPicker
                        disabledReasons={
                            installations.data && !installations.error && options.length === 0
                                ? { github: 'Connect GitHub first' }
                                : {}
                        }
                        isDisabled={create.isPending}
                        kinds={triggerKindOptions}
                        onChange={(picked) => {
                            setKind(picked);
                            if (picked === 'github' && !github) {
                                setGithub(createGithubTriggerDraft(options));
                            }
                        }}
                        value={kind}
                    />
                    {kind === 'github' && github ? (
                        <TriggerGithubFields
                            agentName={agent.displayName}
                            draft={github}
                            isDisabled={create.isPending}
                            loadError={
                                installations.error
                                    ? `Some GitHub installations could not be loaded. ${refusalText(installations.error.message)}`
                                    : null
                            }
                            onChange={setGithub}
                            options={options}
                            serverId={serverId}
                        />
                    ) : null}
                    {error ? (
                        <Alert role="alert" status="danger">
                            <Alert.Indicator />
                            <Alert.Content>
                                <Alert.Description>{refusalText(error.message)}</Alert.Description>
                            </Alert.Content>
                        </Alert>
                    ) : null}
                </Form>
            </Drawer.Body>
            <Drawer.Footer>
                <Button
                    isDisabled={create.isPending}
                    onPress={() => {
                        discard();
                        onCancel();
                    }}
                    type="button"
                    variant="secondary"
                >
                    Cancel
                </Button>
                <Button
                    form={TRIGGER_CREATE_FORM_ID}
                    isDisabled={!(canSubmit || create.isPending)}
                    isPending={create.isPending}
                    type="submit"
                >
                    Create
                </Button>
            </Drawer.Footer>
        </>
    );
}
