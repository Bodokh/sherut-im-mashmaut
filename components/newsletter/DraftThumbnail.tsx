import Image from "next/image";
import { Braces, FileText, MessageSquareQuote } from "lucide-react";
import type { DraftPage } from "@local/newsletter-studio/store";
import { newsletterBrand } from "@/lib/newsletter/brand";
import styles from "./DraftLibrary.module.css";

export function DraftThumbnail({ thumbnail }: Pick<DraftPage["items"][number], "thumbnail">) {
  // Only Staff's own curated assets are safe to request while browsing a directory.
  const photo = thumbnail?.image && newsletterBrand.gallery[thumbnail.image - 1];
  const Mark = thumbnail?.kind === "html" ? Braces : thumbnail?.kind === "quote" ? MessageSquareQuote : FileText;
  return <span className={styles.thumbnail} data-tone={thumbnail?.tone} aria-hidden>
    {photo ? <Image src={photo.src} alt="" width={96} height={68} /> :
      <Mark size={24} strokeWidth={1.6} />}
  </span>;
}
