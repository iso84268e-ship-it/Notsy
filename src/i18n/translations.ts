import type { LanguageCode } from '../types/notsy';

export interface Translations {
  appName: string;
  tagline: string;
  write: string;
  speak: string;
  paste: string;
  notebooks: string;
  allNotes: string;
  pinned: string;
  archive: string;
  trash: string;
  tags: string;
  newNotebook: string;
  notebookNamePlaceholder: string;
  create: string;
  cancel: string;
  save: string;
  delete: string;
  restore: string;
  deleteForever: string;
  emptyTrash: string;
  searchPlaceholder: string;
  privateNotebook: string;
  privateHint: string;
  privateBlockedTitle: string;
  privateBlockedDesc: string;
  smartSave: string;
  summarize: string;
  tasks: string;
  explain: string;
  translate: string;
  cleanup: string;
  readAloud: string;
  stopAudio: string;
  keyPoints: string;
  insights: string;
  askNotebook: string;
  voiceStudio: string;
  mediaAnalyzer: string;
  settings: string;
  noteTitlePlaceholder: string;
  noteBodyPlaceholder: string;
  highlightMode: string;
  editMode: string;
  sendingToAi: string;
  offlineBadge: string;
  staleInsight: string;
  regenerate: string;
  addTag: string;
  pinNote: string;
  unpinNote: string;
  archiveNote: string;
  unarchiveNote: string;
  moveToTrash: string;
  exportMd: string;
  exportJson: string;
  printPdf: string;
  importBackup: string;
  importKeep: string;
  deleteAllData: string;
  deleteAllConfirm: string;
  trashDaysLeft: (days: string) => string;
  trashNotice: string;
  emptyNotesTitle: string;
  emptyNotesAction: string;
  emptyTrashTitle: string;
  emptyArchiveTitle: string;
  undo: string;
  redo: string;
  savedLocally: string;
  themeLabel: string;
  themeSystem: string;
  themeLight: string;
  themeDark: string;
  languageLabel: string;
  numeralsLabel: string;
  numeralsWestern: string;
  numeralsArabic: string;
  speechLangLabel: string;
  aiPrivacyLabel: string;
  aiEnabledLabel: string;
  aiEnabledDesc: string;
  dataBackupLabel: string;
  keepSectionTitle: string;
  keepEnterpriseNote: string;
  paidStudioNote: string;
  skip: string;
  next: string;
  startWriting: string;
  onboarding: Array<{ title: string; body: string }>;
  installApp: string;
  installIosTitle: string;
  installIosBody: string;
  close: string;
  pasteModalTitle: string;
  pasteModalDesc: string;
  pasteModalPlaceholder: string;
  pasteModalAction: string;
  voiceTabs: {
    dictate: string;
    liveChat: string;
    liveTranslate: string;
    uploadAudio: string;
  };
  startMic: string;
  stopMic: string;
  listening: string;
  insertIntoNote: string;
  createNoteFromTranscript: string;
  cleanUpTranscript: string;
  targetLangLabel: string;
  askPlaceholder: string;
  send: string;
  modeNotebook: string;
  modeSearch: string;
  modeMaps: string;
  sourcesLabel: string;
  placesLabel: string;
  sourceNotesLabel: string;
  mediaUploadTitle: string;
  mediaUploadDesc: string;
  analyzeMedia: string;
  mediaPromptPlaceholder: string;
}

const AR: Translations = {
  appName: 'نوتسي',
  tagline: 'اكتب أو قول أي حاجة. نوتسي بيحفظ لك المهم.',
  write: 'اكتب',
  speak: 'اتكلم',
  paste: 'الصق وافهم',
  notebooks: 'الكشاكيل',
  allNotes: 'كل الملاحظات',
  pinned: 'المثبتة',
  archive: 'الأرشيف',
  trash: 'سلة المهملات',
  tags: 'الوسوم',
  newNotebook: 'كشكول جديد',
  notebookNamePlaceholder: 'اسم الكشكول...',
  create: 'إنشاء',
  cancel: 'إلغاء',
  save: 'حفظ',
  delete: 'حذف',
  restore: 'استرجاع',
  deleteForever: 'حذف نهائي',
  emptyTrash: 'تفريغ السلة',
  searchPlaceholder: 'ابحث في ملاحظاتك...',
  privateNotebook: 'كشكول خاص',
  privateHint: 'يمنع إرسال ملاحظات هذا الكشكول للذكاء الاصطناعي',
  privateBlockedTitle: 'هذا الكشكول خاص',
  privateBlockedDesc: 'لن يتم إرسال أي نص منه للذكاء الاصطناعي. أوقف وضع «كشكول خاص» إذا أردت التحليل.',
  smartSave: 'حفظ ذكي',
  summarize: 'ملخص',
  tasks: 'المهام',
  explain: 'اشرح / حل',
  translate: 'ترجم',
  cleanup: 'تنظيف النص',
  readAloud: 'اقرأ بصوت',
  stopAudio: 'إيقاف الصوت',
  keyPoints: 'النقاط المهمة',
  insights: 'ملاحظات الذكاء الاصطناعي',
  askNotebook: 'اسأل كشكولك',
  voiceStudio: 'الصوت والترجمة',
  mediaAnalyzer: 'تحليل الوسائط',
  settings: 'الإعدادات',
  noteTitlePlaceholder: 'عنوان الملاحظة...',
  noteBodyPlaceholder: 'ابدأ الكتابة هنا... يمكنك خلط العربي مع الإنجليزي واستخدام # للعناوين و - [ ] للمهام.',
  highlightMode: 'عرض التمييز',
  editMode: 'تعديل',
  sendingToAi: 'يتم إرسال نص هذه الملاحظة إلى الذكاء الاصطناعي',
  offlineBadge: 'وضع عدم الاتصال — الملاحظات محفوظة على جهازك',
  staleInsight: 'تغيّر النص بعد هذا التحليل',
  regenerate: 'تحديث',
  addTag: 'إضافة وسم',
  pinNote: 'تثبيت',
  unpinNote: 'إلغاء التثبيت',
  archiveNote: 'أرشفة',
  unarchiveNote: 'إرجاع من الأرشيف',
  moveToTrash: 'نقل للسلة',
  exportMd: 'تصدير Markdown',
  exportJson: 'نسخ احتياطي JSON',
  printPdf: 'حفظ كـ PDF',
  importBackup: 'استعادة نسخة JSON',
  importKeep: 'استيراد من Google Keep (ملف JSON)',
  deleteAllData: 'حذف كل البيانات',
  deleteAllConfirm: 'هل أنت متأكد من حذف جميع الكشاكيل والملاحظات نهائياً من هذا الجهاز؟ لا يمكن التراجع.',
  trashDaysLeft: (days) => `متبقي ${days} يوم قبل الحذف النهائي`,
  trashNotice: 'تُحفظ الملاحظات المحذوفة لمدة 30 يوماً قبل حذفها نهائياً.',
  emptyNotesTitle: 'لا توجد ملاحظات هنا بعد',
  emptyNotesAction: 'اكتب أول ملاحظة',
  emptyTrashTitle: 'سلة المهملات فارغة',
  emptyArchiveTitle: 'لا توجد ملاحظات مؤرشفة',
  undo: 'تراجع',
  redo: 'إعادة',
  savedLocally: 'محفوظ محلياً',
  themeLabel: 'المظهر',
  themeSystem: 'النظام',
  themeLight: 'دفتر (فاتح)',
  themeDark: 'مكتب الليل (داكن)',
  languageLabel: 'اللغة',
  numeralsLabel: 'الأرقام',
  numeralsWestern: 'غربية (123)',
  numeralsArabic: 'عربية هندية (١٢٣)',
  speechLangLabel: 'لغة الإملاء الصوتي',
  aiPrivacyLabel: 'الذكاء الاصطناعي والخصوصية',
  aiEnabledLabel: 'تفعيل ميزات الذكاء الاصطناعي',
  aiEnabledDesc: 'عند الإيقاف يعمل نوتسي كدفتر محلي فقط بدون إرسال أي نص.',
  dataBackupLabel: 'البيانات والنسخ الاحتياطي',
  keepSectionTitle: 'Google Keep',
  keepEnterpriseNote:
    'ربط Google Keep المباشر متاح فقط لحسابات الشركات (Google Workspace Enterprise). لحسابات Gmail الشخصية، صدّر ملاحظاتك من Google Takeout بصيغة JSON واستوردها هنا مباشرةً بدون إنترنت.',
  paidStudioNote:
    'بعض ميزات الوسائط المتقدمة (Deep Research المستقل، توليد الفيديو/الصور 4K/الموسيقى) تحتاج مفتاح API مدفوع. الميزات الأساسية، البحث المباشر، الخرائط، الصوت، والترجمة الفورية تعمل مباشرةً.',
  skip: 'تخطي',
  next: 'التالي',
  startWriting: 'ابدأ الكتابة',
  onboarding: [
    {
      title: 'دفترك اليومي… لكن أذكى',
      body: 'اكتب أو اتكلم بالمصري أو الإنجليزي في نفس الصفحة. نوتسي يحفظ كل حاجة على جهازك حتى بدون إنترنت.',
    },
    {
      title: 'الماركر يعلّم على المهم تلقائياً',
      body: 'اضغط «حفظ ذكي» ليختار نوتسي العنوان والوسوم ويظلّل الجمل الأساسية جوه النص بنفسه.',
    },
    {
      title: 'ملخصات ومهام وشرح بالخطوات',
      body: 'حوّل أي فقرة طويلة لمهام جاهزة أو ملخص واضح أو شرح مسألة خطوة بخطوة، مع احترام خصوصيتك.',
    },
  ],
  installApp: 'تثبيت التطبيق',
  installIosTitle: 'تثبيت نوتسي على الآيفون أو الآيباد',
  installIosBody: 'اضغط زر المشاركة في Safari ثم اختر «إضافة إلى الشاشة الرئيسية».',
  close: 'إغلاق',
  pasteModalTitle: 'الصق وافهم',
  pasteModalDesc: 'الصق أي فقرة أو رسالة طويلة، وسينظمها نوتسي بعنوان ووسوم وتمييز للنقاط المهمة.',
  pasteModalPlaceholder: 'الصق النص هنا...',
  pasteModalAction: 'إنشاء وتنظيم الملاحظة',
  voiceTabs: {
    dictate: 'إملاء وتفريغ',
    liveChat: 'محادثة صوتية',
    liveTranslate: 'ترجمة فورية',
    uploadAudio: 'رفع ملف صوتي',
  },
  startMic: 'ابدأ التحدث',
  stopMic: 'إيقاف',
  listening: 'جاري الاستماع…',
  insertIntoNote: 'إدراج في الملاحظة الحالية',
  createNoteFromTranscript: 'إنشاء ملاحظة جديدة',
  cleanUpTranscript: 'تنظيف النص',
  targetLangLabel: 'الترجمة إلى',
  askPlaceholder: 'اسأل في ملاحظاتك أو ابحث على الويب أو الخرائط...',
  send: 'إرسال',
  modeNotebook: 'كشكولي',
  modeSearch: 'بحث ويب',
  modeMaps: 'خرائط',
  sourcesLabel: 'المصادر',
  placesLabel: 'الأماكن',
  sourceNotesLabel: 'من ملاحظاتك',
  mediaUploadTitle: 'ارفع صورة أو فيديو أو ملف صوتي',
  mediaUploadDesc: 'يقرأ نوتسي النصوص والصور والفيديو ويفهم المحتوى لتضيفه مباشرةً إلى كشكولك.',
  analyzeMedia: 'تحليل وإضافة للملاحظات',
  mediaPromptPlaceholder: 'ما الذي تريد استخراجه؟ (مثال: اكتب النص وحل المسألة)',
};

const EN: Translations = {
  appName: 'Notsy',
  tagline: 'Write or say anything. Notsy keeps what matters.',
  write: 'Write',
  speak: 'Speak',
  paste: 'Paste & understand',
  notebooks: 'Notebooks',
  allNotes: 'All notes',
  pinned: 'Pinned',
  archive: 'Archive',
  trash: 'Trash',
  tags: 'Tags',
  newNotebook: 'New notebook',
  notebookNamePlaceholder: 'Notebook name...',
  create: 'Create',
  cancel: 'Cancel',
  save: 'Save',
  delete: 'Delete',
  restore: 'Restore',
  deleteForever: 'Delete forever',
  emptyTrash: 'Empty trash',
  searchPlaceholder: 'Search your notes...',
  privateNotebook: 'Private notebook',
  privateHint: 'Blocks sending notes in this notebook to AI',
  privateBlockedTitle: 'This notebook is private',
  privateBlockedDesc: 'Nothing here is sent to AI. Turn off Private mode on this notebook to run AI actions.',
  smartSave: 'Smart save',
  summarize: 'Summarize',
  tasks: 'Tasks',
  explain: 'Explain / Solve',
  translate: 'Translate',
  cleanup: 'Clean up',
  readAloud: 'Read aloud',
  stopAudio: 'Stop audio',
  keyPoints: 'Key points',
  insights: 'AI insights',
  askNotebook: 'Ask my notebook',
  voiceStudio: 'Voice & Live',
  mediaAnalyzer: 'Media reader',
  settings: 'Settings',
  noteTitlePlaceholder: 'Note title...',
  noteBodyPlaceholder: 'Start writing here... Mix Arabic and English freely. Use # for headings and - [ ] for checkboxes.',
  highlightMode: 'Highlighted',
  editMode: 'Edit',
  sendingToAi: 'Sending this note text to AI',
  offlineBadge: 'Offline — your notes are saved on this device',
  staleInsight: 'Note changed since this insight',
  regenerate: 'Update',
  addTag: 'Add tag',
  pinNote: 'Pin',
  unpinNote: 'Unpin',
  archiveNote: 'Archive',
  unarchiveNote: 'Unarchive',
  moveToTrash: 'Move to trash',
  exportMd: 'Export Markdown',
  exportJson: 'Backup JSON',
  printPdf: 'Save as PDF',
  importBackup: 'Restore JSON backup',
  importKeep: 'Import Google Keep JSON',
  deleteAllData: 'Delete all data',
  deleteAllConfirm: 'Permanently delete all notebooks and notes from this device? This cannot be undone.',
  trashDaysLeft: (days) => `${days}d left before removal`,
  trashNotice: 'Deleted notes stay in Trash for 30 days before permanent removal.',
  emptyNotesTitle: 'No notes here yet',
  emptyNotesAction: 'Write your first note',
  emptyTrashTitle: 'Trash is empty',
  emptyArchiveTitle: 'No archived notes',
  undo: 'Undo',
  redo: 'Redo',
  savedLocally: 'Saved locally',
  themeLabel: 'Appearance',
  themeSystem: 'System',
  themeLight: 'Notebook (Light)',
  themeDark: 'Night desk (Dark)',
  languageLabel: 'Language',
  numeralsLabel: 'Numerals',
  numeralsWestern: 'Western (123)',
  numeralsArabic: 'Arabic-Indic (١٢٣)',
  speechLangLabel: 'Dictation language',
  aiPrivacyLabel: 'AI & Privacy',
  aiEnabledLabel: 'Enable AI features',
  aiEnabledDesc: 'When turned off, Notsy runs strictly as an offline local notebook.',
  dataBackupLabel: 'Data & Backup',
  keepSectionTitle: 'Google Keep',
  keepEnterpriseNote:
    'Direct Google Keep API access is restricted to enterprise Google Workspace accounts. For personal Gmail accounts, export your notes via Google Takeout as JSON and import them offline here.',
  paidStudioNote:
    'Paid-only models (autonomous Deep Research, 4K image, video, and music generation) require a billing-enabled key. Core AI, live Search, Maps grounding, voice, and live translation run directly.',
  skip: 'Skip',
  next: 'Next',
  startWriting: 'Start writing',
  onboarding: [
    {
      title: 'Your paper notebook, made smart',
      body: 'Write or speak in Egyptian Arabic or English on the same page. Everything stays on your device offline.',
    },
    {
      title: 'Marker highlights that find what matters',
      body: 'Tap Smart save to generate a title, 1–3 tags, and verbatim highlights drawn straight across your note.',
    },
    {
      title: 'Summaries, tasks, and step-by-step solving',
      body: 'Turn any messy paragraph into checkboxes, clear summaries, translations, or worked explanations privately.',
    },
  ],
  installApp: 'Install app',
  installIosTitle: 'Install Notsy on iPhone or iPad',
  installIosBody: 'Tap the Share button in Safari, then choose Add to Home Screen.',
  close: 'Close',
  pasteModalTitle: 'Paste & understand',
  pasteModalDesc: 'Paste any long paragraph or message. Notsy will title it, tag it, and highlight what matters.',
  pasteModalPlaceholder: 'Paste your text here...',
  pasteModalAction: 'Create & organize note',
  voiceTabs: {
    dictate: 'Dictate',
    liveChat: 'Live voice',
    liveTranslate: 'Live translate',
    uploadAudio: 'Audio file',
  },
  startMic: 'Start speaking',
  stopMic: 'Stop',
  listening: 'Listening…',
  insertIntoNote: 'Insert into current note',
  createNoteFromTranscript: 'Create new note',
  cleanUpTranscript: 'Clean up',
  targetLangLabel: 'Translate to',
  askPlaceholder: 'Ask your notes, search the web, or look up places...',
  send: 'Send',
  modeNotebook: 'My notes',
  modeSearch: 'Web search',
  modeMaps: 'Maps',
  sourcesLabel: 'Sources',
  placesLabel: 'Places',
  sourceNotesLabel: 'From your notes',
  mediaUploadTitle: 'Upload a photo, video, or audio clip',
  mediaUploadDesc: 'Notsy reads images, analyzes videos, and transcribes audio straight into your notebook.',
  analyzeMedia: 'Analyze & save to notes',
  mediaPromptPlaceholder: 'What should Notsy extract? (e.g. Transcribe and solve step by step)',
};

export function getTranslations(lang: LanguageCode): Translations {
  return lang === 'ar' ? AR : EN;
}
