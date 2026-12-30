const SUPPORT_EMAIL = "support@imashmaut.co.il";
const PRIVACY_EMAIL = "privacy@imashmaut.co.il";

function internationalDigits(phone: string) {
  return `972${phone.slice(1).replaceAll("-", "")}`;
}

export const contactPhone = "058-757-5290";
export const contactPhoneInternational = `+${internationalDigits(contactPhone)}`;
export const switchboardPhone = "073-214-6400";
export const switchboardPhoneInternational = `+${internationalDigits(switchboardPhone)}`;
export const inquiriesWhatsApp = "055-307-0928";

export const contactLinks = {
  emailAddress: SUPPORT_EMAIL,
  officeEmailAddress: "office@imashmaut.co.il",
  email: `mailto:${SUPPORT_EMAIL}`,
  privacyEmailAddress: PRIVACY_EMAIL,
  privacyEmail: `mailto:${PRIVACY_EMAIL}`,
  phone: `tel:${contactPhoneInternational}`,
  switchboard: `tel:${switchboardPhoneInternational}`,
  officeWhatsapp: `https://wa.me/${internationalDigits(contactPhone)}`,
  whatsapp: `https://wa.me/${internationalDigits(inquiriesWhatsApp)}`,
} as const;

export const communityLinks = {
  educators: "https://chat.whatsapp.com/LLI5TMYAmqlIrgA3mROqpK",
  parents: "https://chat.whatsapp.com/FQMPkTlHxlY0qIe0eRvpGZ",
  girlsBlog: "https://chat.whatsapp.com/Lhuo6e4NxgjDVvtw49Zhaz",
} as const;

export const socialLinks = {
  facebook: "https://www.facebook.com/people/%D7%A9%D7%99%D7%A8%D7%95%D7%AA-%D7%A2%D7%9D-%D7%9E%D7%A9%D7%9E%D7%A2%D7%95%D7%AA/61592063100590/",
  instagram: "https://www.instagram.com/imashmaut/",
  youtube: "https://www.youtube.com/@imashmaut",
  x: "https://x.com/imashmaut",
  whatsapp: contactLinks.whatsapp,
} as const;

export const donationLink =
  "https://pay.grow.link/MTA0NDUz~a4669f7a4707643f9a4e4e454cbf1bc8-MzgzODMxMQ";
