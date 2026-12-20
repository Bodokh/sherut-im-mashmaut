"use client";

import type { AriaAttributes } from "react";
import { DirectionProvider } from "@base-ui/react/direction-provider";
import { Select } from "@base-ui/react/select";
import { Check, ChevronDown } from "lucide-react";
import { dir, type Locale } from "@/i18n/config";
import { cn } from "@/lib/cn";
import styles from "./FormSelect.module.css";

type FormSelectProps = Pick<AriaAttributes, "aria-invalid" | "aria-describedby"> & {
  id: string;
  name: string;
  label: string;
  locale: Locale;
  items: readonly { value: string; label: string }[];
  disabled: boolean;
  className?: string;
  labelClassName?: string;
};

export function FormSelect({ name, label, locale, items, disabled, className, labelClassName, ...trigger }: FormSelectProps) {
  return (
    <DirectionProvider direction={dir(locale)}>
      <Select.Root name={name} items={items} defaultValue={items[0]?.value} disabled={disabled} modal={false}>
        <label htmlFor={trigger.id} className={labelClassName}>{label}</label>
        <Select.Trigger {...trigger} className={cn(styles.trigger, className)}>
          <Select.Value />
          <Select.Icon className={styles.chevron}>
            <ChevronDown size={18} strokeWidth={2.2} aria-hidden />
          </Select.Icon>
        </Select.Trigger>
        <Select.Portal>
          <Select.Positioner className={styles.positioner} align="start" alignItemWithTrigger={false} sideOffset={6}>
            <Select.Popup className={styles.popup}>
              <Select.List aria-label={label} className={styles.list}>
                {items.map(({ value, label }) => (
                  <Select.Item key={value} value={value} className={styles.item}>
                    <Select.ItemText>{label}</Select.ItemText>
                    <Select.ItemIndicator className={styles.check}>
                      <Check size={16} strokeWidth={2.6} aria-hidden />
                    </Select.ItemIndicator>
                  </Select.Item>
                ))}
              </Select.List>
            </Select.Popup>
          </Select.Positioner>
        </Select.Portal>
      </Select.Root>
    </DirectionProvider>
  );
}
