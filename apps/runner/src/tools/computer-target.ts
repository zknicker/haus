export const computerTargetDescription =
    'Run on another Computer, by name or id from `haus computer list`. Omit to run on your Machine.';

export const commandPurposeDescription =
    'What the command does in a few plain words, like “Run the inbox tests”. People following along see this instead of the command.';

export const computerTargetBounds = { maxLength: 200, minLength: 1, pattern: '\\S' } as const;
