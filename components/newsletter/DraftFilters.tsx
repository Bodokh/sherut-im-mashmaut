"use client";

import Form from "next/form";
import { useEffect, useRef, type ReactNode } from "react";
import type { readDraftQuery } from "@/lib/newsletter/draft-query";
import styles from "./DraftLibrary.module.css";

// The GET form also works before hydration. Changing a filter starts at page one.
export function DraftFilters({ action, children, query }: {
  action: string; children: ReactNode; query: ReturnType<typeof readDraftQuery>;
}) {
  const form = useRef<HTMLFormElement>(null);
  // Reconcile back/forward and reset links without remounting the focused filter.
  useEffect(() => {
    if (!form.current) return;
    for (const [name, value] of Object.entries(query)) {
      const field = form.current.elements.namedItem(name);
      if (field instanceof HTMLSelectElement) field.value = String(value ?? "");
      if (field instanceof HTMLInputElement) {
        if (field.type === "checkbox") field.checked = Boolean(value);
        else if (document.activeElement !== field) field.value = String(value);
      }
    }
  }, [query]);
  return <Form ref={form} action={action} role="search" scroll={false} prefetch={false} className={styles.filters}
    onChange={event => {
      const target = event.target;
      if (target instanceof HTMLSelectElement || (target instanceof HTMLInputElement && target.type === "checkbox")) {
        event.currentTarget.requestSubmit();
      }
    }}>
    {children}
  </Form>;
}
