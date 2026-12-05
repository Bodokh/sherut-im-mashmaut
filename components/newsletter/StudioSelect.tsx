import type { ReactNode } from "react";
import { ChevronDown, type LucideIcon } from "lucide-react";
import styles from "./StudioSelect.module.css";

// Keep the same permission-filtered links available before hydration. Native
// disclosure puts the destinations in document flow even on a short screen.
export function StudioSelect({ icon: Icon, label, tool, children }: {
  icon: LucideIcon;
  label: string;
  tool?: string;
  children: ReactNode;
}) {
  return (
    <details className={styles.compact} key={tool ?? label}>
      <summary>
        <Icon aria-hidden size={19} />
        <span>{tool ? <><small>{label}</small>{tool}</> : label}</span>
        <ChevronDown aria-hidden size={18} />
      </summary>
      {children}
    </details>
  );
}
