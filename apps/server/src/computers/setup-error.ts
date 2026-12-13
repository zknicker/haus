export class ComputerSetupDeniedError extends Error {
    readonly code?: 'computer_machine_unlinked';

    constructor(message: string, code?: 'computer_machine_unlinked') {
        super(message);
        this.code = code;
        this.name = 'ComputerSetupDeniedError';
    }
}
