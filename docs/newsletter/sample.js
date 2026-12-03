// Editorial sample for the local preview. Image numbers correspond to lib/gallery.ts.
const samples = {
  he: {
    subject: 'איך נראה יום שלישי רגיל בשירות?',
    preheader: 'שאלות שכדאי לקחת איתך למפגש עם מי שכבר הייתה שם.',
    blocks: [
      {
        type: 'hero',
        image: 2,
        alt: 'מבט מצדי האולם על הקהל ועל מרצה על הבמה',
        eyebrow: 'לקראת השירות',
        title: 'איך נראה יום שלישי רגיל?',
        body: 'בפעם הבאה שתפגשי מישהי ששירתה בתפקיד שמסקרן אותך, בקשי ממנה לספר לך על יום אחד, מהבוקר ועד הערב. לפעמים דווקא הפרטים הקטנים עוזרים לך לדמיין את עצמך שם.'
      },
      {
        type: 'text',
        title: 'איפה מתחילים כשיש כל כך הרבה אפשרויות?',
        body: 'נסי להיזכר ביום שחזרת ממנו הביתה עייפה ומרוצה. אולי הדרכת קבוצה, אולי עזרת לחברה להבין משהו מסובך, ואולי ישבת בשקט עד שמצאת פתרון לבעיה שהעסיקה אותך כל השבוע. מה באותו יום נתן לך את התחושה הזאת?\n\nכתבי לך דבר אחד שהיית רוצה שיחזור על עצמו גם בשירות. עכשיו יש לך שאלה שאפשר לקחת לכל מפגש. אם למשל נהנית להדריך, תוכלי לשאול כמה זמן במהלך השבוע באמת מבלים עם הקבוצה ואיך מתכוננים למפגשים איתה.'
      },
      {
        type: 'split',
        image: 5,
        alt: 'מרצה על במה לפני וילון כהה ושלט של העמותה',
        eyebrow: 'שיחה בגובה העיניים',
        title: 'ומה קרה בחודש הראשון?',
        body: 'כשמישהי מספרת על תפקיד שהיא כבר מכירה היטב, קל לשכוח שגם לה היה יום ראשון. שאלי אותה מה הפתיע אותה בהתחלה, מי עזרה לה להיכנס לעניינים ומתי הרגישה בפעם הראשונה שהיא יודעת מה לעשות.',
        action: 'להיכרות עם המרצות',
        url: 'https://www.imashmaut.co.il/team'
      },
      {
        type: 'quote',
        body: 'אם הייתי יכולה להצטרף אלייך ליום אחד בשירות, איזה חלק ביום היית רוצה שאראה?',
        caption: 'שאלה שכדאי לשמור לשיחה הבאה'
      },
      {
        type: 'gallery',
        image: 3,
        alt: 'קבוצת נשים בפעילות במעגל באולם עם דלתות ירוקות',
        image2: 4,
        alt2: 'נשים עומדות עם מנחה ליד במה ומושבים אדומים',
        caption: 'רגעים מהמפגשים שלנו, במעגל וקרוב לבמה.'
      },
      {
        type: 'split',
        reverse: true,
        image: 6,
        alt: 'מרצה בחדר הרצאות לצד מצגת מוקרנת',
        eyebrow: 'אחרי המפגש',
        title: 'רגע לפני שהולכות הביתה',
        body: 'קחי לך דקה עם חברה. כל אחת תספר מה הכי סקרן אותה ומה עדיין לא ברור לה. גם אם ישבתן זו לצד זו, יכול להיות ששמתן לב לדברים שונים.\n\nנשארה לך שאלה אישית? אפשר לגשת למרצה בסוף ולשאול אם יש לה כמה דקות לשיחה.'
      },
      {
        type: 'photo',
        image: 7,
        alt: 'קהל יושב באולם הרצאות מול מרצה ומסך הקרנה',
        caption: 'גם כשהאולם מלא, יש מקום לשאלה שלך.'
      },
      {
        type: 'callout',
        title: 'רוצה שנגיע גם לכיתה שלך?',
        body: 'שתפי את המחנכת או את היועצת בשאלה שמעסיקה אותך ואת החברות שלך. יחד תוכלו לבחור הרצאה שמתאימה לכיתה ולתאם איתנו מפגש.',
        action: 'לבחירת הרצאה לכיתה',
        url: 'https://www.imashmaut.co.il/lectures'
      }
    ]
  },
  en: {
    subject: 'What does an ordinary Tuesday in service look like?',
    preheader: 'Questions to take along when you meet someone who’s been there.',
    blocks: [
      {
        type: 'hero',
        image: 2,
        alt: 'A view across an auditorium audience toward a speaker on stage',
        eyebrow: 'Preparing for service',
        title: 'What’s an ordinary Tuesday like?',
        body: 'Next time you meet a woman who served in a role you’re curious about, ask her to walk you through one day, from morning to evening. Sometimes the small details help you picture yourself there.'
      },
      {
        type: 'text',
        title: 'With so many options, where do you start?',
        body: 'Think of a day when you came home tired and happy. Maybe you led a group, helped a friend understand something tricky or finally found a quiet hour to solve a problem you’d been thinking about all week. What made that day feel so satisfying?\n\nWrite down one thing you’d like to do regularly during your service. Now you have a question to take into any conversation. If you loved leading a group, for instance, ask how much time you’d spend with the group each week and how you’d prepare for those sessions.'
      },
      {
        type: 'split',
        image: 5,
        alt: 'A woman speaking on stage in front of a dark curtain and an organization banner',
        eyebrow: 'In conversation',
        title: 'What was the first month like?',
        body: 'When someone knows her role inside out, it’s easy to forget that she had a first day, too. Ask what surprised her, who helped her settle in and when she first felt she knew what she was doing.',
        action: 'Meet our speakers',
        url: 'https://www.imashmaut.co.il/en/team'
      },
      {
        type: 'quote',
        body: 'If I could join you for one day of your service, which part would you want me to see?',
        caption: 'A question to save for your next conversation'
      },
      {
        type: 'gallery',
        image: 3,
        alt: 'A group of women taking part in a circle activity in a hall with green doors',
        image2: 4,
        alt2: 'Women standing with a facilitator near a stage and red auditorium seats',
        caption: 'Moments from our gatherings, in a circle and by the stage.'
      },
      {
        type: 'split',
        reverse: true,
        image: 6,
        alt: 'A woman presenting in a lecture room beside a projected slide',
        eyebrow: 'After the talk',
        title: 'Before you head home',
        body: 'Take a minute with a friend. Tell each other what caught your attention and what you’re still wondering about. Even if you sat side by side, you may have picked up on different things.\n\nWould you rather ask a question in private? Catch the speaker at the end and ask if she has a few minutes to talk.'
      },
      {
        type: 'photo',
        image: 7,
        alt: 'A seated lecture hall audience facing a presenter and a projection screen',
        caption: 'Even in a full auditorium, there’s room for your question.'
      },
      {
        type: 'callout',
        title: 'Would you like us to visit your class?',
        body: 'Tell your teacher or school counselor what you and your friends have been wondering about. Together you can choose a talk that fits your class and arrange a visit with us.',
        action: 'Explore school talks',
        url: 'https://www.imashmaut.co.il/en/lectures'
      }
    ]
  }
};
