export function WorkingDots({ active }: { active: boolean }) {
    return (
        <span
            aria-hidden={active ? undefined : true}
            aria-label={active ? 'Working' : undefined}
            className="working-dots"
            data-active={active}
            role={active ? 'img' : undefined}
        >
            <span className="working-dots__dot" />
            <span className="working-dots__dot" />
            <span className="working-dots__dot" />
        </span>
    );
}
