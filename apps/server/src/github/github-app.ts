import {
    createGithubAppJwtSigner,
    type GithubAppConfig,
    type GithubAppEnvironment,
    type GithubAppJwtSigner,
    readGithubAppConfig,
} from './app-auth.ts';
import type { GithubApiTransport } from './github-api.ts';

export interface GithubApp {
    config: GithubAppConfig;
    signer: GithubAppJwtSigner;
    transport: GithubApiTransport;
}

export async function createGithubApp(
    config: GithubAppConfig,
    transport: GithubApiTransport = {}
): Promise<GithubApp> {
    return { config, signer: await createGithubAppJwtSigner(config), transport };
}

export async function githubAppFromEnvironment(
    environment: GithubAppEnvironment
): Promise<GithubApp | null> {
    const config = readGithubAppConfig(environment);
    return config ? await createGithubApp(config) : null;
}
