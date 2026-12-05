"use client";

import { StudioDropdown } from "@local/newsletter-studio/StudioDropdown";
import { useRouter } from "next/navigation";
import styles from "./Studio.module.css";

export function StudioSelect({ label, current, links }: {
  label: string; current: string; links: { href: string; label: string }[];
}) {
  const router = useRouter();
  return (
    <StudioDropdown className={styles.sectionSelect} aria-label={label} value={current}
      onChange={event => router.push(event.currentTarget.value)}>
      {links.map(link => <option value={link.href} key={link.href}>{link.label}</option>)}
    </StudioDropdown>
  );
}
