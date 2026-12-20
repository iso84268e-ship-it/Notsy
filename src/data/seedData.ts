import type { AppSettings, Note, Notebook } from '../types/notsy';
import { computeSourceHash } from '../utils/notebookUtils';

export const DEFAULT_SETTINGS: AppSettings = {
  theme: 'light',
  language: 'ar',
  numerals: 'western',
  speechLang: 'ar-EG',
  aiEnabled: true,
  onboardingDone: false,
};

export function createSeedData(): { notebooks: Notebook[]; notes: Note[] } {
  const now = new Date();
  const daysAgo = (d: number) => new Date(now.getTime() - d * 86400_000).toISOString();

  const notebooks: Notebook[] = [
    {
      id: 'nb-daily',
      name: 'يومي وأفكار',
      isPrivate: false,
      color: 'blue',
      createdAt: daysAgo(14),
      updatedAt: daysAgo(0),
    },
    {
      id: 'nb-study',
      name: 'مذاكرة ومسائل',
      isPrivate: false,
      color: 'amber',
      createdAt: daysAgo(12),
      updatedAt: daysAgo(1),
    },
    {
      id: 'nb-private',
      name: 'ملاحظات خاصة',
      isPrivate: true,
      color: 'rose',
      createdAt: daysAgo(10),
      updatedAt: daysAgo(3),
    },
  ];

  const welcomeContent = `دي أول صفحة في كشكولك الذكي. تقدر تكتب بالعربي المصري أو الإنجليزي في نفس السطر، وكل حاجة بتتحفظ على جهازك حتى لو الإنترنت قطع.

لما تكتب أو تلزق فقرة طويلة، اضغط على زر «حفظ ذكي» وهتلاقي الماركر الأصفر بيعلّم على الجمل المهمة جوه الكلام نفسه، وكمان يطلع لك عنوان مناسب ووسوم.

## جرّب الحاجات دي
- [x] اكتب أو املي ملاحظة بالصوت من زرار «اتكلم»
- [ ] جرّب زرار «ملخص» أو «المهام» على أي ملاحظة
- [ ] اسأل كشكولك عن أي معلومة قديمة

We also support full English LTR paragraphs automatically inside the same note, so technical notes and bilingual meetings stay readable.`;

  const meetingContent = `الاجتماع مع فريق التصميم كان يوم التلات الساعة ١٠ الصبح وخلصنا فيه أهم القرارات للإطلاق التجريبي:

اتفقنا إن النسخة الأولى تركز على تجربة الدفتر البسيطة وسرعة البحث أوفلاين بدون تعقيد. مريم هتخلص أيقونات الموبايل قبل يوم الخميس، وكريم هيراجع سرعة الكتابة على Safari.

الموعد النهائي للتسليم الداخلي يوم الأحد الجاي الساعة ٥ العصر، ولازم نجهز ملف ملاحظات تجريبية بالعربي والإنجليزي عشان نجرب التمييز الأصفر.`;

  const physicsContent = `مسألة فيزياء — قانون نيوتن التاني:

جسم كتلته 4 kg موضوع على سطح أفقي أملس، أثّرت عليه قوة أفقية مقدارها 20 N لمدة 3 ثواني بدءاً من السكون.

المطلوب:
1. احسب عجلة حركة الجسم (a)
2. احسب سرعة الجسم بعد 3 ثواني (v)
3. احسب المسافة المقطوعة خلال هذه الفترة (d)`;

  const privateContent = `أفكار شخصية وحسابات سريعة:
تذكير بمراجعة ميزانية الشهر الجاي وإيجار الشقة يوم ١ يناير.
الكشكول ده مقفول على وضع «خاص» يعني نوتسي مش هيبعت أي حرف منه لأي سيرفر ذكاء اصطناعي.`;

  const notes: Note[] = [
    {
      id: 'note-welcome',
      notebookId: 'nb-daily',
      title: 'أهلاً بيك في نوتسي',
      content: welcomeContent,
      tags: ['البداية', 'دليل'],
      isPinned: true,
      isArchived: false,
      deletedAt: null,
      createdAt: daysAgo(0),
      updatedAt: daysAgo(0),
      revision: 1,
      origin: 'local',
      keySentences: [
        'كل حاجة بتتحفظ على جهازك حتى لو الإنترنت قطع',
        'اضغط على زر «حفظ ذكي» وهتلاقي الماركر الأصفر بيعلّم على الجمل المهمة جوه الكلام نفسه',
        'We also support full English LTR paragraphs automatically inside the same note',
      ],
      insights: [
        {
          id: 'ins-welcome-sum',
          noteId: 'note-welcome',
          kind: 'summary',
          content:
            'نوتسي دفتر يومي محلي يعمل بدون إنترنت ويدعم العربية والإنجليزية معاً، مع ميزة «حفظ ذكي» التي تميّز الجمل المهمة مباشرةً داخل النص.',
          model: 'gemini-3.5-flash-lite',
          promptVersion: 'summarize-v1.0.0',
          sourceHash: computeSourceHash(welcomeContent),
          createdAt: daysAgo(0),
        },
      ],
    },
    {
      id: 'note-meeting',
      notebookId: 'nb-daily',
      title: 'قرارات اجتماع التصميم',
      content: meetingContent,
      tags: ['شغل', 'اجتماع'],
      isPinned: false,
      isArchived: false,
      deletedAt: null,
      createdAt: daysAgo(1),
      updatedAt: daysAgo(1),
      revision: 1,
      origin: 'paste',
      keySentences: [
        'اتفقنا إن النسخة الأولى تركز على تجربة الدفتر البسيطة وسرعة البحث أوفلاين',
        'الموعد النهائي للتسليم الداخلي يوم الأحد الجاي الساعة ٥ العصر',
      ],
      insights: [
        {
          id: 'ins-meeting-tasks',
          noteId: 'note-meeting',
          kind: 'tasks',
          content: '',
          model: 'gemini-3.5-flash-lite',
          promptVersion: 'tasks-v1.0.0',
          sourceHash: computeSourceHash(meetingContent),
          createdAt: daysAgo(1),
          items: [
            { id: 't-1', text: 'مريم تخلص أيقونات الموبايل قبل يوم الخميس', done: false },
            { id: 't-2', text: 'كريم يراجع سرعة الكتابة على Safari', done: false },
            { id: 't-3', text: 'تجهيز ملاحظات تجريبية بالعربي والإنجليزي قبل الأحد ٥ العصر', done: false },
          ],
        },
      ],
    },
    {
      id: 'note-physics',
      notebookId: 'nb-study',
      title: 'مسألة قانون نيوتن التاني',
      content: physicsContent,
      tags: ['فيزياء', 'مذاكرة'],
      isPinned: false,
      isArchived: false,
      deletedAt: null,
      createdAt: daysAgo(2),
      updatedAt: daysAgo(2),
      revision: 1,
      origin: 'local',
      keySentences: ['جسم كتلته 4 kg', 'قوة أفقية مقدارها 20 N لمدة 3 ثواني'],
      insights: [],
    },
    {
      id: 'note-private',
      notebookId: 'nb-private',
      title: 'ميزانية الشهر',
      content: privateContent,
      tags: ['شخصي'],
      isPinned: false,
      isArchived: false,
      deletedAt: null,
      createdAt: daysAgo(3),
      updatedAt: daysAgo(3),
      revision: 1,
      origin: 'local',
      keySentences: [],
      insights: [],
    },
  ];

  return { notebooks, notes };
}
