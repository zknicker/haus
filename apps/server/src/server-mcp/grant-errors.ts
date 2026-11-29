import { McpDeniedError } from './errors.ts';

/**
 * Grant refusals stay `McpDeniedError`s, so the human tRPC path keeps its FORBIDDEN mapping and
 * message; the subclasses let the Agent API give each refusal its own stable code.
 */

/** The Project and the connection are not on the same Server. */
export class McpGrantScopeError extends McpDeniedError {
    constructor() {
        super('The Project and MCP connection must share a Server.');
        this.name = 'McpGrantScopeError';
    }
}

/** Access can only be turned on for a connection that is connected. */
export class McpGrantDisconnectedError extends McpDeniedError {
    constructor() {
        super('Connect this MCP server before adding it to a Project.');
        this.name = 'McpGrantDisconnectedError';
    }
}

/** The calling Agent is not a connection admin on this Server. */
export class ConnectionAdminRequiredError extends McpDeniedError {
    constructor() {
        super(
            'This Agent is not a connection admin. A Server Owner or Admin can turn on Manage connections under Permissions on its Captain profile, or add the connection in Project settings → Connections.'
        );
        this.name = 'ConnectionAdminRequiredError';
    }
}

export class McpGrantProjectArchivedError extends McpDeniedError {
    constructor() {
        super('This Project is archived. Restore it before changing its connections.');
        this.name = 'McpGrantProjectArchivedError';
    }
}
