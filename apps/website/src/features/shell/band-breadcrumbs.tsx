import { Breadcrumbs, Button, Dropdown, Label } from '@heroui/react';
import { breadcrumbsVariants } from '@heroui/styles';
import { ArrowRight01Icon, MoreHorizontalIcon } from '@hugeicons-pro/core-stroke-rounded';
import type { ReactNode } from 'react';
import { useParams } from 'react-router-dom';
import { Icon } from '../../components/ui/icon.tsx';
import { serverRoute } from '../servers/server-routes.ts';
import { type BandCrumb, collapseTrail, crumbKey } from './band-trail.ts';
import { CrumbDropTarget } from './crumb-drop-target.tsx';

export function BandBreadcrumbs({
    children,
    crumbs,
    current,
    home = true,
}: {
    children?: ReactNode;
    crumbs: readonly BandCrumb[];
    current?: BandCrumb;
    home?: boolean;
}) {
    const { slug = '' } = useParams();
    const trail = collapseTrail(crumbs);
    return (
        <nav aria-label="Breadcrumb" className="focus-room min-w-0 overflow-hidden">
            <Breadcrumbs separator={bandCrumbSeparator}>
                {home ? <Breadcrumbs.Item href={serverRoute(slug)}>Haus</Breadcrumbs.Item> : null}
                {trail.leading.map(linkedCrumb)}
                {trail.hidden.length > 0 ? <FoldedCrumbs crumbs={trail.hidden} /> : null}
                {trail.trailing.map(linkedCrumb)}
                {children}
                {current ? (
                    <Breadcrumbs.Item>
                        <CrumbLabel crumb={current} />
                    </Breadcrumbs.Item>
                ) : null}
            </Breadcrumbs>
        </nav>
    );
}

export function linkedCrumb(crumb: BandCrumb) {
    return (
        <Breadcrumbs.Item href={crumb.href} key={crumbKey(crumb)} onPress={crumb.onPress}>
            <CrumbLabel crumb={crumb} />
        </Breadcrumbs.Item>
    );
}

function CrumbLabel({ crumb }: { crumb: BandCrumb }) {
    const label =
        (crumb.mark ?? crumb.identifier) ? (
            <span className="flex min-w-0 items-center gap-1.5">
                {crumb.mark ? (
                    <span aria-hidden="true" className="contents">
                        {crumb.mark}
                    </span>
                ) : null}
                {crumb.identifier ? <span className="shrink-0">{crumb.identifier}</span> : null}
                <span className="min-w-0 truncate">{crumb.label}</span>
            </span>
        ) : (
            crumb.label
        );
    return crumb.drop ? <CrumbDropTarget drop={crumb.drop}>{label}</CrumbDropTarget> : label;
}

const separatorClassName = breadcrumbsVariants().separator();

export const bandCrumbSeparator = <Icon icon={ArrowRight01Icon} />;

export function FoldedCrumbs({ crumbs }: { crumbs: readonly BandCrumb[] }) {
    return (
        <Breadcrumbs.Item>
            {() => (
                <>
                    <Dropdown>
                        <Button
                            aria-label="Show enclosing places"
                            isIconOnly
                            size="sm"
                            variant="ghost"
                        >
                            <Icon icon={MoreHorizontalIcon} size={16} />
                        </Button>
                        <Dropdown.Popover placement="bottom start">
                            <Dropdown.Menu aria-label="Enclosing places">
                                {crumbs.map((crumb) => (
                                    <Dropdown.Item
                                        href={crumb.href}
                                        id={crumbKey(crumb)}
                                        key={crumbKey(crumb)}
                                        onAction={crumb.onPress}
                                        textValue={crumb.label}
                                    >
                                        <Label>{crumb.label}</Label>
                                    </Dropdown.Item>
                                ))}
                            </Dropdown.Menu>
                        </Dropdown.Popover>
                    </Dropdown>
                    <Icon
                        className={separatorClassName}
                        data-slot="breadcrumbs-separator"
                        icon={ArrowRight01Icon}
                    />
                </>
            )}
        </Breadcrumbs.Item>
    );
}
