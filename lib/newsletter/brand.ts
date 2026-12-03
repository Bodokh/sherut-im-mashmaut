import type { NewsletterBrand } from "@local/newsletter-studio/brand";
import { galleryPhotos } from "../gallery";
import { SITE_ORIGIN } from "../site-origin";

export const newsletterBrand: NewsletterBrand = {
  name: { he: "שירות עם משמעות", en: "Service with Meaning" },
  tagline: { he: "ערכים · זהות · שליחות" },
  logo: "/images/logo-mark.png",
  site: SITE_ORIGIN,
  contact: "support@imashmaut.co.il",
  address: {
    he: "ע״ר 580843829 · מעלה הדקל 8, מצפה רמון 8060000",
    en: "580843829 · 8 Ma’ale HaDekel St., Mitzpe Ramon 8060000, Israel",
  },
  privacyUrl: { he: SITE_ORIGIN + "/privacy", en: SITE_ORIGIN + "/en/privacy" },
  gallery: galleryPhotos,
};
