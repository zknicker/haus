import { Loader, type LoaderProps } from '@heroui-pro/react';

type LoadingMarkProps = Pick<LoaderProps, 'aria-label' | 'color' | 'label' | 'size'> & {
    'aria-hidden'?: true;
};

export function LoadingMark({ color = 'current', size = 'sm', ...props }: LoadingMarkProps) {
    return <Loader {...props} color={color} size={size} variant="classic" />;
}
