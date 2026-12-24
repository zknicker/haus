const leadingEmoji =
    /^([\p{Extended_Pictographic}\p{Regional_Indicator}][^\s\p{L}\p{N}]*)\s+(\S.*)$/su;

export function TaskRowTitle({ title }: { title: string }) {
    const [, emoji, name] = leadingEmoji.exec(title) ?? [];
    if (!emoji) {
        return title;
    }
    return (
        <>
            <span className="task-row-emoji">{emoji}</span> {name}
        </>
    );
}
