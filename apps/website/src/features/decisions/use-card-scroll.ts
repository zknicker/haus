import { useReducedMotion } from 'motion/react';
import * as React from 'react';
import { scrollBehavior } from './decision-motion.ts';

const cardTopGap = 32;
const activeLine = 120;

export function useCardScroll(onActiveChange: (id: string) => void) {
    const reducedMotion = useReducedMotion();
    const pageRef = React.useRef<HTMLDivElement>(null);
    const steering = React.useRef(false);
    const latestChange = React.useRef(onActiveChange);
    latestChange.current = onActiveChange;

    React.useEffect(() => {
        const page = pageRef.current;
        if (!page) {
            return;
        }
        let frame = 0;
        const spy = () => {
            cancelAnimationFrame(frame);
            frame = requestAnimationFrame(() => {
                if (steering.current) {
                    return;
                }
                const id = activeCardId(page);
                if (id) {
                    latestChange.current(id);
                }
            });
        };
        const settle = () => {
            steering.current = false;
        };
        page.addEventListener('scroll', spy, { passive: true });
        page.addEventListener('scrollend', settle);
        return () => {
            cancelAnimationFrame(frame);
            page.removeEventListener('scroll', spy);
            page.removeEventListener('scrollend', settle);
        };
    }, []);

    const scrollToCard = (id: string) => {
        const page = pageRef.current;
        const card = page?.querySelector<HTMLElement>(`[data-decision-card="${id}"]`);
        if (!(page && card)) {
            return;
        }
        const top =
            page.scrollTop +
            card.getBoundingClientRect().top -
            page.getBoundingClientRect().top -
            cardTopGap;
        const target = Math.max(0, Math.min(top, page.scrollHeight - page.clientHeight));
        if (Math.abs(target - page.scrollTop) < 1) {
            return;
        }
        steering.current = !reducedMotion;
        page.scrollTo({ behavior: scrollBehavior(reducedMotion), top: target });
    };

    return { pageRef, scrollToCard };
}

function activeCardId(page: HTMLElement) {
    const cards = [...page.querySelectorAll<HTMLElement>('[data-decision-card]')];
    if (page.scrollTop + page.clientHeight >= page.scrollHeight - 2) {
        return cards.at(-1)?.dataset.decisionCard;
    }
    const line = page.getBoundingClientRect().top + activeLine;
    const passed = cards.filter((card) => card.getBoundingClientRect().top <= line);
    return (passed.at(-1) ?? cards[0])?.dataset.decisionCard;
}
