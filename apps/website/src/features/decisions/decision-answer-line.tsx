export function DecisionAnswerLine({ answer }: { answer: string }) {
    return (
        <p className="text-foreground" data-selectable-text="">
            Answered: <strong className="font-semibold">{answer}</strong>
        </p>
    );
}
