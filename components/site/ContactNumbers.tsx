import type { Dictionary } from "@/i18n/dictionaries";
import { contactLinks } from "@/lib/contact";
import { WhatsAppIcon } from "./WhatsAppIcon";

const linkStyle = "inline-flex min-h-11 items-center gap-2 font-medium tabular-nums underline-offset-4 hover:underline";

/** The two phone entries in a contact directory. Only the office takes calls. */
export function ContactNumbers({ details, className }: {
  details: Dictionary["contact"]["details"];
  className?: string;
}) {
  return (
    <>
      <div className={className}>
        <dt className="text-sm">{details.phoneLabel}</dt>
        <dd className="flex flex-wrap items-center gap-x-5">
          <a href={contactLinks.phone} className={linkStyle}>
            <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.9" aria-hidden="true">
              <path d="M5 4.5C5 3.7 5.7 3 6.5 3h2.1c.7 0 1.3.5 1.5 1.2l.8 2.9a1.5 1.5 0 0 1-.6 1.6l-1.3 1a12.6 12.6 0 0 0 5.3 5.3l1-1.3a1.5 1.5 0 0 1 1.6-.6l2.9.8c.7.2 1.2.8 1.2 1.5v2.1c0 .8-.7 1.5-1.5 1.5H18C10.8 19 5 13.2 5 6V4.5Z" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <span className="sr-only">{details.phoneLabel}</span>
            <bdi dir="ltr">{details.phone}</bdi>
          </a>
          <a href={contactLinks.officeWhatsapp} target="_blank" rel="noopener noreferrer" className={linkStyle}>
            <WhatsAppIcon className="size-5" />
            {details.whatsappLabel}
            <span className="sr-only">{details.phoneLabel}</span>
          </a>
        </dd>
      </div>
      <div className={className}>
        <dt className="text-sm">{details.hotlineLabel}</dt>
        <dd>
          <a href={contactLinks.whatsapp} target="_blank" rel="noopener noreferrer" className={linkStyle}>
            <WhatsAppIcon className="size-5" />
            <span className="sr-only">{details.hotlineLabel}</span>
            <bdi dir="ltr">{details.hotline}</bdi>
          </a>
        </dd>
      </div>
    </>
  );
}
