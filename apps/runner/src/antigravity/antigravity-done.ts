const mostLines = 50;
const mostCharacters = 500;

export class AntigravityDone {
    private done: readonly string[] = [];

    get lines() {
        return this.done;
    }

    ran(toolName: string, input: unknown, isError = false) {
        this.add(`${toolName} ${JSON.stringify(input)}`, isError ? ' (failed)' : '');
    }

    wrote(text: string) {
        this.add(`wrote: ${text.trim().replace(/\s+/gu, ' ')}`);
    }

    private add(line: string, ending = '') {
        const short =
            line.length > mostCharacters
                ? `${line.slice(0, mostCharacters).toWellFormed()}…`
                : line;
        this.done = [...this.done, `${short}${ending}`].slice(-mostLines);
    }
}
