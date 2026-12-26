import { McpDeniedError } from './errors.ts';

export class McpGrantScopeError extends McpDeniedError {
    constructor() {
        super('The Project and MCP connection must share a Server.');
        this.name = 'McpGrantScopeError';
    }
}

export class McpGrantDisconnectedError extends McpDeniedError {
    constructor() {
        super('Connect this MCP server before adding it to a Project.');
        this.name = 'McpGrantDisconnectedError';
    }
}

export class ConnectionAdminRequiredError extends McpDeniedError {
    constructor() {
        super(
            'This Agent is not a connection admin. A Server Owner or Admin can turn on Manage connections under Permissions on its Captain profile, or add the connection in Settings → Projects → your Project → Connections.'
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
