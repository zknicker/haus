import * as React from 'react';
import Markdown, { type ExtraProps } from 'react-markdown';
import { ImageLightbox } from '../../components/chats/image-lightbox.tsx';
import { MarkdownCodeBlock } from '../../components/code/markdown-code-block.tsx';
import { WideTable } from '../mentions/reference-link.tsx';
import { pullRequestHtmlPlugins } from './pull-request-html.ts';
import { PullRequestLink } from './pull-request-link.tsx';

const components = {
    a: ProseLink,
    img: ProseImage,
    pre: MarkdownCodeBlock,
    table: WideTable,
    video: ProseVideo,
};

export const PullRequestProse = React.memo(function PullRequestProse({ html }: { html: string }) {
    const plugins = React.useMemo(() => pullRequestHtmlPlugins(html), [html]);
    return (
        <div className="markdown issue-prose" data-selectable-text="">
            <Markdown components={components} rehypePlugins={plugins}>
                {''}
            </Markdown>
        </div>
    );
});

function ProseLink({ children, href, node }: React.ComponentProps<'a'> & ExtraProps) {
    const picture = ownPicture(node);
    if (picture) {
        return <Picture {...picture} />;
    }
    if (!(href && URL.canParse(href))) {
        return children;
    }
    return <PullRequestLink url={href}>{children}</PullRequestLink>;
}

function ProseImage({ alt = '', node: _node, ...image }: React.ComponentProps<'img'> & ExtraProps) {
    return <img {...image} alt={alt} referrerPolicy="no-referrer" />;
}

function ProseVideo({ src }: React.ComponentProps<'video'>) {
    return (
        <video className="max-w-full rounded-lg" controls preload="metadata" src={src}>
            <track kind="captions" />
        </video>
    );
}

function Picture({ alt, src, width }: { alt: string; src: string; width: number | undefined }) {
    const [open, setOpen] = React.useState(false);
    const name = alt || 'Image';
    return (
        <>
            <button
                aria-label={`Open ${name}`}
                className="inline-block max-w-full align-middle"
                onClick={() => setOpen(true)}
                type="button"
            >
                <img
                    alt={alt}
                    className="h-auto max-w-full rounded-lg"
                    referrerPolicy="no-referrer"
                    src={src}
                    width={width}
                />
            </button>
            {open ? (
                <ImageLightbox
                    dataUrl={src}
                    download={{ filename: name, kind: 'link' }}
                    filename={name}
                    onOpenChange={setOpen}
                    open
                />
            ) : null}
        </>
    );
}

function ownPicture(link: ExtraProps['node']) {
    const [image, ...rest] = link?.children ?? [];
    if (image?.type !== 'element' || image.tagName !== 'img' || rest.length > 0) {
        return null;
    }
    const { alt, src, width } = image.properties;
    const href = link?.properties.href;
    if (typeof src !== 'string' || typeof href !== 'string' || address(src) !== address(href)) {
        return null;
    }
    return { alt: String(alt ?? ''), src, width: Number(width) || undefined };
}

function address(url: string) {
    return url.split('?')[0];
}
