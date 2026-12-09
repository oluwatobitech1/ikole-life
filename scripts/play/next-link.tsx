// Stand-in for next/link, which the page's button component imports but the preview never uses.
import type { AnchorHTMLAttributes } from "react";
export default function Link({ href, ...props }: AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) { return <a href={href} {...props} />; }
