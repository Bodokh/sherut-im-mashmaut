import { renderNewsletterEmail } from "@local/newsletter-studio/email";
import type { NewsletterContent } from "@local/newsletter-studio/model";
import { newsletterBrand } from "./brand";

// Work only on the package renderer’s escaped output. Never parse arbitrary staff HTML.
export function reviewEmail(content: NewsletterContent) {
  const brand = newsletterBrand;
  const { html, text } = renderNewsletterEmail({ brand, content, test: true });
  const assets = new Map([brand.logo, ...brand.gallery.map(image => image.src)]
    .filter(src => /^\/images\/[\w./-]+$/.test(src))
    .map(src => [new URL(src, brand.site).href, src]));
  const remoteHosts = new Set<string>();
  const preview = html
    .replace("<head>", '<head><meta name="referrer" content="no-referrer">')
    .replace(/(<a\b[^>]*?) href="[^"]*"/g, "$1")
    .replace(/<img src="([^"]*)"/g, (_, url: string) => {
      const path = assets.get(url);
      if (path) return '<img src="' + path + '"';
      remoteHosts.add(new URL(url).host);
      return '<img data-remote="' + url + '"';
    });
  return { html: preview, text, remoteHosts: [...remoteHosts], language: content.language };
}
