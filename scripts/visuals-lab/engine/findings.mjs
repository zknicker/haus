export const findingsFileFor = (slug) => `${slug}.findings.json`;

export const fenceFilesFor = (slug, fenceCount) =>
    Array.from({ length: fenceCount }, (_, index) =>
        index === 0 ? `${slug}.visual.html` : `${slug}-${index + 1}.visual.html`
    );
