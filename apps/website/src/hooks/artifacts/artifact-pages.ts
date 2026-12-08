export const artifactPageSize = 50;

export function nextArtifactOffset(
    lastPage: readonly unknown[],
    pages: readonly (readonly unknown[])[]
): number | undefined {
    return lastPage.length < artifactPageSize ? undefined : pages.length * artifactPageSize;
}
