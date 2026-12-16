import { mountSiteHeader } from './header.ts';

const mount: Element | null = document.querySelector('[data-site-header]');
if (mount !== null) mountSiteHeader(mount);
