"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import { joinSubmissionSchema, type JoinSubmission } from "@/lib/mentoring/features/join/validation";
import { localizedPath } from "@/lib/routes";
import { Button } from "@/components/ui/Button";
import { FormSelect } from "./FormSelect";
import styles from "./MentoringJoinForm.module.css";

const endpoint = "/api/mentoring/join";
type Field = keyof JoinSubmission;
type Copy = Dictionary["joinMentoring"];

export function MentoringJoinForm({ copy, locale }: { copy: Copy; locale: Locale }) {
  const status = useRef<HTMLDivElement>(null);
  const submitting = useRef(false);
  const [state, setState] = useState<"idle" | "sending" | "sent">("idle");
  const [error, setError] = useState("");
  const [invalid, setInvalid] = useState<Partial<Record<Field, string>>>({});

  useEffect(() => {
    if (state === "sent") status.current?.focus();
  }, [state]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current) return;
    const form = event.currentTarget;
    const fields = Array.from(new FormData(form)).filter(([, value]) => String(value).trim());
    const parsed = joinSubmissionSchema.safeParse(Object.fromEntries(fields));
    setError("");
    if (!parsed.success) {
      const errors: Partial<Record<Field, string>> = {};
      for (const issue of parsed.error.issues) {
        const field = issue.path[0] as Field;
        errors[field] = field === "displayName" ? copy.invalidName : field === "phone" ? copy.invalidPhone : copy.invalid;
      }
      setInvalid(errors);
      const first = form.querySelector<HTMLElement>(`#${field(Object.keys(errors)[0] as Field).id}`);
      if (first instanceof HTMLElement) {
        const details = first.closest("details");
        if (details) details.open = true;
        first.focus();
      }
      return;
    }

    submitting.current = true;
    setInvalid({});
    setState("sending");
    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed.data),
      });
      if (response.ok && (await response.json()).ok === true) {
        setState("sent");
        return;
      }
      setError(response.status === 429 ? copy.rateLimited : [400, 422].includes(response.status) ? copy.invalid : copy.unavailable);
    } catch {
      setError(copy.unavailable);
    } finally {
      submitting.current = false;
    }
    setState("idle");
  }

  function field(name: Field) {
    const id = name === "displayName" ? "join-name" : `join-${name}`;
    return { id, name, "aria-invalid": invalid[name] ? true : undefined, "aria-describedby": invalid[name] ? `${id}-error` : undefined };
  }

  function fieldError(name: Field) {
    return invalid[name] ? <span id={field(name)["aria-describedby"]} role="alert">{invalid[name]}</span> : null;
  }

  return (
    <section id="join" className={styles.section} aria-labelledby="join-title" tabIndex={-1}>
      <div className={`shell ${styles.layout}`}>
        <div>
          <h2 id="join-title">{copy.title}</h2>
          {state !== "sent" && <p className={styles.lead}>{copy.lead}</p>}
        </div>
        {state === "sent" ? (
          <div className={styles.success} role="status" tabIndex={-1} ref={status}>
            <h3>{copy.sent}</h3>
            <p>{copy.next}</p>
          </div>
        ) : (
          <form action={endpoint} method="post" noValidate onSubmit={submit} aria-describedby="join-privacy">
            <fieldset disabled={state === "sending"}>
              <div className={styles.grid}>
                <label>{copy.name} *
                  <input {...field("displayName")} required minLength={2} maxLength={160} autoComplete="name" />
                  {fieldError("displayName")}
                </label>
                <label>{copy.phone} *
                  <input {...field("phone")} type="tel" dir="ltr" required maxLength={40} autoComplete="tel" placeholder="050-123-4567" />
                  {fieldError("phone")}
                </label>
                <div>
                  <FormSelect
                    {...field("serviceType")}
                    label={copy.serviceType}
                    locale={locale}
                    disabled={state === "sending"}
                    className={styles.choice}
                    items={[
                      { value: "", label: copy.optional },
                      { value: "national", label: copy.national },
                      { value: "military", label: copy.military },
                    ]}
                  />
                  {fieldError("serviceType")}
                </div>
                <div>
                  <FormSelect
                    {...field("serviceStage")}
                    label={copy.serviceStage}
                    locale={locale}
                    disabled={state === "sending"}
                    className={styles.choice}
                    items={[
                      { value: "", label: copy.optional },
                      { value: "before", label: copy.before },
                      { value: "during", label: copy.during },
                      { value: "after", label: copy.after },
                    ]}
                  />
                  {fieldError("serviceStage")}
                </div>
              </div>
              <details>
                <summary>{copy.more}</summary>
                <p>{copy.caution}</p>
                <div className={styles.grid}>
                  <label>{copy.servicePlace}
                    <input {...field("servicePlace")} maxLength={240} />
                    {fieldError("servicePlace")}
                  </label>
                  <label>{copy.serviceRole}
                    <input {...field("serviceRole")} maxLength={240} />
                    {fieldError("serviceRole")}
                  </label>
                </div>
              </details>
              <p id="join-privacy" className={styles.privacy}>
                {copy.privacy} <a href={localizedPath(locale, "privacy")} target="_blank" rel="noopener noreferrer">{copy.privacyLink}</a>
              </p>
              <div className={styles.actions}>
                <Button type="submit" arrow size="lg" disabled={state === "sending"}>
                  {state === "sending" ? copy.sending : copy.submit}
                </Button>
                <a href={`${localizedPath(locale, "contact")}#contact-form`}>{copy.alternative}</a>
              </div>
              {error && <p role="alert">{error}</p>}
            </fieldset>
          </form>
        )}
      </div>
    </section>
  );
}
