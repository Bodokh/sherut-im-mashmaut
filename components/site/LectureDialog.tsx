"use client";

import { useRef, type ReactNode } from "react";
import styles from "./TeamProfiles.module.css";

export function LectureDialog({ speaker, title, titleLabel, detailsLabel, closeLabel, children }: {
  speaker: string;
  title: string;
  titleLabel: string;
  detailsLabel: string;
  closeLabel: string;
  children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);

  return (
    <>
      <button type="button" className={styles.lecture} aria-haspopup="dialog"
        onClick={() => {
          const panel = dialog.current;
          if (!panel) return;
          panel.showModal();
          panel.scrollTop = 0;
        }}>
        <span>
          <span className={styles.lectureLabel}>{titleLabel}</span>
          <strong>{title}</strong>
          <span className="sr-only"> · {detailsLabel} · {speaker}</span>
        </span>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
          <path d="M5 12h14m-6-6 6 6-6 6" />
        </svg>
      </button>
      <dialog ref={dialog} aria-label={`${speaker} · ${title}`} className={styles.dialog}
        onClick={event => { if (event.target === event.currentTarget) event.currentTarget.close(); }}>
        <div>
          <div className={styles.toolbar} data-theme="dark">
            <strong>{speaker}</strong>
            <button type="button" aria-label={closeLabel} onClick={() => dialog.current?.close()}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
                <path d="m6 6 12 12M18 6 6 18" />
              </svg>
            </button>
          </div>
          <div className={styles.details}>
            <span className={styles.lectureLabel}>{titleLabel}</span>
            <h2>{title}</h2>
            {children}
          </div>
        </div>
      </dialog>
    </>
  );
}
