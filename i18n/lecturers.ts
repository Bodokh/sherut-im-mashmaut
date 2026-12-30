import type { Locale } from "./config";

export type LecturerId = "odelia" | "hila" | "liron" | "tal";

export type Lecturer = {
  name: string;
  role: string;
  bio: string[];
  title: string;
  summary: string[];
  goals: string[];
  unique: string[];
  closing: string;
};

export const lectureLabels = {
  he: {
    details: "על המרצה וההרצאה",
    close: "סגירת פרטי ההרצאה",
    bio: "אודות המרצה",
    title: "שם ההרצאה",
    proposedTitle: "שם ההרצאה המוצע",
    summary: "על ההרצאה",
    goals: "מטרות ההרצאה",
    unique: "ייחודיות ההרצאה",
    audience: "קהל היעד: תלמידות כיתות י״א–י״ב.",
  },
  en: {
    details: "About the speaker and the talk",
    close: "Close talk details",
    bio: "About the speaker",
    title: "Talk title",
    proposedTitle: "Proposed talk title",
    summary: "About the talk",
    goals: "Goals of the talk",
    unique: "What makes this talk different",
    audience: "For girls in grades 11 and 12.",
  },
} satisfies Record<Locale, Record<string, string>>;

export const lecturers = {
  he: {
    odelia: {
      name: "עו״ד אודליה קדמי",
      role: "מייסדת עמותת ״שירות עם משמעות״ – עורכת דין, חברת מועצה, יזמת חברתית ולוחמת לשעבר",
      bio: [
        "תושבת זכרון יעקב, בוגרת אולפנית אלישבע. שירתה כלוחמת אב״כ בחיל ההנדסה הקרבית. משלבת בהרצאותיה ניסיון אישי, תובנות משירותה הצבאי ועשייה ציבורית וחברתית.",
      ],
      title: "לבחור נכון. באמת.",
      summary: [
        "הרצאה מעוררת מחשבה העוסקת בבחירה בין שירות לאומי לשירות צבאי, תוך העמקת הזהות היהודית, חיזוק העולם האמוני והערכי והיכרות עם האתגרים והאפשרויות במסלולי השירות השונים.",
        "ההרצאה משלבת סיפור אישי וכלים מעשיים לבחירת שירות משמעותי מתוך ידע, אחריות, היכרות עצמית ותחושת שליחות.",
      ],
      goals: [
        "העמקת הזהות היהודית וחיזוק תחושת השייכות לעם ישראל.",
        "טיפוח החוסן האישי, האמוני והערכי.",
        "עידוד תהליך של בירור פנימי וחשיבה עצמאית.",
        "הקניית כלים לקבלת החלטה מושכלת.",
        "זיהוי חוזקות, יכולות ושאיפות אישיות.",
        "שמירה על הזהות היהודית לאורך תקופת השירות.",
        "עידוד תחושת שליחות ואחריות כלפי העם והמדינה.",
      ],
      unique: [
        "שיתוף מניסיון אישי, שיח של אמת, חשיבה ביקורתית וחיבור בין הזהות היהודית, עולם האידיאלים ומציאות השירות, לצד אפשרות לליווי אישי מתמשך לאחר ההרצאה.",
      ],
      closing: "לתרום מתוך זהות, אמונה ושליחות.",
    },
    hila: {
      name: "הילה גולדשטיין",
      role: "בת 31, תושבת קריית גת, מדריכת כושר צבאית לשעבר",
      bio: [
        "נולדה ברוסיה ועלתה לישראל בגיל חמש. גדלה באשקלון והתמודדה לאורך ילדותה ונעוריה עם אתגרים אישיים ומשפחתיים, ובהם תאונה ומאבק לקבלת אזרחות ישראלית.",
        "שירתה בצה״ל כמדריכת כושר והתגיירה בסיום שירותה הצבאי. בעקבות קשר עם משפחה מארחת, עברה תהליך התחזקות ולמדה במדרשה. כיום נשואה ואם לשלושה ילדים.",
      ],
      title: "לגלות את עצמי, לבחור את דרכי",
      summary: [
        "הרצאה אישית ומעוררת השראה המציגה מסע חיים ייחודי של התמודדות, בחירה, גילוי הזהות היהודית ובניית עולם אמוני.",
        "באמצעות סיפורה האישי וניסיונה בשירות הצבאי, הילה מבקשת לעורר חשיבה פנימית על סדרי עדיפויות בחיים, משמעות התרומה לעם ישראל והקשבה לכוחות ולכישרונות האישיים.",
      ],
      goals: [
        "העמקת הזהות היהודית ותחושת השייכות לעם ישראל.",
        "חיזוק העולם האמוני והערכי.",
        "היכרות עם מציאות השירות הצבאי מתוך ניסיון אישי.",
        "הכרה בערך המשפחה ובחשיבותה.",
        "פיתוח חשיבה עצמאית מול השפעות חברתיות ותרבותיות.",
        "זיהוי כישרונות וחוזקות אישיות.",
        "עידוד תרומה משמעותית לעם ישראל וליישובו של עולם.",
      ],
      unique: [
        "היכרות בלתי אמצעית עם העולם החילוני והדתי, סיפור חיים המשלב עלייה לארץ, שירות צבאי, גיור וחזרה בתשובה, ומתוך כך הצגת נקודת מבט ייחודית על בחירה, זהות, אמונה ושליחות.",
      ],
      closing: "להכיר את הכוחות שבי ולגלות את השליחות שלי.",
    },
    liron: {
      name: "לירון פרי",
      role: "צורפת, קצינה לשעבר, אם לחמישה",
      bio: [
        "תושבת היישוב נריה, אם לחמישה וצורפת במקצועה. שירתה בצה״ל כקצינת שלישות ובניהול בית משפט צבאי.",
        "השירות הצבאי העניק לה ניסיון משמעותי ותובנות עמוקות בנוגע לדרכי התרומה לעם ולמדינה. כיום, בין הבית לסטודיו, היא מאמינה כי תרומה משמעותית אינה תלויה במסגרת השירות, אלא במיצוי הכוחות והיכולות האישיים.",
      ],
      title: "לא איפה שירתת, אלא איזה חותם השארת",
      summary: [
        "הרצאה מעוררת מחשבה המשלבת ניסיון אישי מהשירות הצבאי ותובנות מהחיים שלאחריו.",
        "ההרצאה מבקשת להרחיב את ההסתכלות על מושג התרומה לעם ולמדינה, תוך חיבור לזהות היהודית, לעולם הערכים, לכישרונות האישיים ולשאיפות לעתיד.",
      ],
      goals: [
        "בחינה מעמיקה של המושג ״שירות משמעותי״.",
        "העמקת הזהות היהודית ותחושת השליחות.",
        "עידוד חשיבה עצמאית ובחירה מושכלת.",
        "הכרה במגוון דרכי התרומה לעם ולמדינה.",
        "זיהוי כישרונות, חוזקות ויכולות אישיות.",
        "חיבור בין הבחירה במסלול השירות לבין השאיפות לעתיד.",
        "חיזוק ההבנה שתרומה משמעותית אינה מסתיימת בתום השירות.",
      ],
      unique: [
        "מתוך ניסיונה האישי כקצינה בצה״ל, לירון מציגה נקודת מבט המבקשת לבחון מחדש את המושג ״שירות משמעותי״ ומאתגרת את התפיסה שלפיה התרומה המשמעותית ביותר לעם ולמדינה מתקיימת בהכרח במסגרת הצבאית.",
        "ההרצאה מדגישה כי משמעות השירות אינה נמדדת בלבישת מדים, אלא באיכות התרומה, במיצוי הכוחות והכישרונות האישיים, בהתאמה לצורכי עם ישראל ובחותם שהאדם משאיר אחריו.",
      ],
      closing: "מה שחשוב הוא לא איפה שירתת, אלא איך תרמת ואיזה חותם השארת.",
    },
    tal: {
      name: "טל גלר",
      role: "עורכת דין, אחות, מפקדת לשעבר, אם לארבעה",
      bio: [
        "תושבת היישוב נריה, אם לארבעה, בעלת תשובה, עורכת דין ואחות.",
        "שירתה בצה״ל כמפקדת כיתה וכמפקדת מחלקת טירונים. במסגרת שירותה הצבאי לקחה חלק בגירוש מגוש קטיף.",
        "בעלת ניסיון בהרצאות ובמפגשים עם תלמידות אולפנה בנושא שירות משמעותי.",
      ],
      title: "בין אידיאלים למציאות – לבחור מתוך זהות",
      summary: [
        "הרצאה מעוררת מחשבה המבוססת על סיפור חיים אישי, ניסיון פיקודי בשירות הצבאי ותהליך של חזרה בתשובה.",
        "ההרצאה עוסקת במפגש שבין עולם האידיאלים למציאות השירות, בחשיבות הזהות היהודית ובצורך לקיים תהליך בירור מעמיק לקראת בחירת מסלול השירות.",
      ],
      goals: [
        "העמקת הזהות היהודית והחיבור למקורות ישראל.",
        "חיזוק החוסן האישי, האמוני והערכי.",
        "היכרות עם מורכבויות השירות הצבאי מתוך ניסיון אישי ופיקודי.",
        "פיתוח חשיבה עצמאית ושיקול דעת.",
        "בחינת ההתאמה בין הערכים האישיים למסלול השירות.",
        "הקניית כלים להתמודדות עם דילמות ערכיות ומוסריות.",
        "עידוד תחושת שליחות ואחריות כלפי העם והמדינה.",
      ],
      unique: [
        "נקודת מבט ייחודית הנובעת מניסיון פיקודי בצה״ל ומהשתתפות במסגרת השירות הצבאי בגירוש הכואב מגוש קטיף, אירוע אסון לאומי וכשבר עמוק בתולדות עם ישראל ומדינת ישראל.",
        "לצד זאת, סיפור חייה כולל תהליך אישי של חזרה בתשובה, שיבה למקורות ישראל והעמקת הזהות היהודית.",
        "מתוך מכלול חוויות אלו, ההרצאה מעוררת בירור עמוק בנוגע למפגש שבין ערכים, אמונה, שליחות ומציאות השירות, ומדגישה את החשיבות שבקבלת החלטות מתוך מודעות, אחריות וזהות יהודית מבוססת.",
      ],
      closing: "לבחור מתוך זהות, אמונה ואחריות.",
    },
  },
  en: {
    odelia: {
      name: "Adv. Odelia Kadmi",
      role: "Founder of Service with Meaning, attorney, council member, social entrepreneur and former combat soldier",
      bio: [
        "Odelia lives in Zikhron Ya’akov and graduated from Ulpanit Elisheva. She served in a chemical, biological and nuclear defense unit in the IDF Combat Engineering Corps. Her talks draw on her military experience and her work in public and community life.",
      ],
      title: "Choosing Well. Choosing Honestly.",
      summary: [
        "Odelia explores the choice between national and military service. She invites students to consider their Jewish identity, faith and values as they weigh the challenges and opportunities each path offers.",
        "Through her own story, she shares practical ways to make an informed choice grounded in self-knowledge, responsibility and a sense of purpose.",
      ],
      goals: [
        "Deepen Jewish identity and strengthen ties to the Jewish people.",
        "Build personal resilience and draw strength from faith and values.",
        "Encourage self-reflection and independent thinking.",
        "Learn practical ways to make an informed decision.",
        "Recognize personal strengths, abilities and aspirations.",
        "Stay connected to Jewish identity throughout service.",
        "Develop a sense of purpose and responsibility toward the people and State of Israel.",
      ],
      unique: [
        "Odelia draws on her experience to start an honest conversation about how Jewish identity and ideals meet the realities of service. She encourages critical thinking, and students can continue with individual mentoring after the talk.",
      ],
      closing: "Let identity, faith and purpose guide how you give.",
    },
    hila: {
      name: "Hila Goldstein",
      role: "31, from Kiryat Gat, former military fitness instructor",
      bio: [
        "Hila was born in Russia and moved to Israel at five. Growing up in Ashkelon, she and her family faced challenges that included an accident and a struggle to obtain Israeli citizenship.",
        "She served as an IDF fitness instructor and converted to Judaism at the end of her service. A bond with a host family led her to deepen her religious practice and study at a women’s seminary. She is married and has three children.",
      ],
      title: "Discovering Myself, Choosing My Path",
      summary: [
        "Hila tells the story of the challenges she faced, the choices she made and how she discovered her Jewish identity and built a life of faith.",
        "Drawing on her life and military service, she asks students to consider their priorities, what it means to contribute to the Jewish people and how to recognize their own strengths and talents.",
      ],
      goals: [
        "Deepen Jewish identity and a sense of belonging to the Jewish people.",
        "Strengthen faith and personal values.",
        "Understand the realities of military service through a firsthand account.",
        "Recognize the importance of family.",
        "Think independently in the face of social and cultural pressures.",
        "Identify personal talents and strengths.",
        "Find meaningful ways to contribute to the Jewish people and the wider world.",
      ],
      unique: [
        "Hila knows both secular and religious life firsthand. Her experiences of immigration, military service, conversion and religious observance shape her perspective on choice, identity, faith and purpose.",
      ],
      closing: "I want to recognize my strengths and discover my calling.",
    },
    liron: {
      name: "Liron Peri",
      role: "Jeweler, former officer and mother of five",
      bio: [
        "Liron lives in Neria, raises five children and works as a jeweler. She served in the IDF as a personnel officer and helped run a military court.",
        "Military service gave her a deeper understanding of how people can contribute to Israel. Today, between home and her studio, she believes that people can make a meaningful contribution in any setting by using their strengths and abilities to the full.",
      ],
      title: "Wherever You Served, What Mark Did You Leave?",
      summary: [
        "Liron brings together experiences from her military service and insights from the years that followed.",
        "She invites students to consider the many ways they can serve their people and country, drawing on their Jewish identity, values, talents and hopes for the future.",
      ],
      goals: [
        "Explore what “meaningful service” means.",
        "Deepen Jewish identity and a sense of purpose.",
        "Encourage independent thinking and informed choices.",
        "Recognize the many ways to contribute to the people and State of Israel.",
        "Identify personal talents, strengths and abilities.",
        "Connect the choice of service with longer-term aspirations.",
        "See how meaningful contributions can continue after service ends.",
      ],
      unique: [
        "As a former IDF officer, Liron questions the assumption that military service is necessarily the most meaningful way to contribute to Israel.",
        "She asks students to look beyond the uniform and consider the quality of their contribution, how fully they use their talents, how well they meet the needs of the Jewish people and the mark they leave.",
      ],
      closing: "Wherever you serve, what matters is how you contribute and the mark you leave.",
    },
    tal: {
      name: "Tal Geller",
      role: "Attorney, nurse, former commander and mother of four",
      bio: [
        "Tal lives in Neria and is a mother of four, an attorney and a nurse. She has returned to religious observance.",
        "She served as an IDF squad commander and commanded a platoon of recruits. During her service, she took part in the expulsion from Gush Katif.",
        "She has given talks and led discussions about meaningful service with students at religious girls’ high schools.",
      ],
      title: "Between Ideals and Reality – Letting Identity Guide Your Choice",
      summary: [
        "Tal draws on her own life, her experience in military command and her return to religious observance.",
        "She explores how ideals meet the realities of service, why Jewish identity matters and which questions students should consider carefully before choosing a path.",
      ],
      goals: [
        "Deepen Jewish identity and connections to Jewish sources.",
        "Build personal resilience and draw strength from faith and values.",
        "Explore the complexities of military service through a commander’s experience.",
        "Develop independent thinking and sound judgment.",
        "Consider how well a service path fits personal values.",
        "Learn ways to navigate ethical and moral dilemmas.",
        "Develop a sense of purpose and responsibility toward the people and State of Israel.",
      ],
      unique: [
        "Tal speaks from her experience as an IDF commander who took part in the painful expulsion from Gush Katif, an event she sees as a national tragedy and a deep rupture in the history of the Jewish people and the State of Israel.",
        "She also shares her return to religious observance, her renewed connection to Jewish sources and her deepening Jewish identity.",
        "These experiences open a discussion about how values, faith and a sense of purpose meet the realities of service. Tal encourages students to make thoughtful, responsible choices grounded in a strong Jewish identity.",
      ],
      closing: "Let identity, faith and responsibility guide your choice.",
    },
  },
} satisfies Record<Locale, Record<LecturerId, Lecturer>>;
