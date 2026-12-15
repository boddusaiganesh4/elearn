/** The public pages and the links between them. */
export type NavItem = { label: string; href: string; items?: { label: string; href: string; help: string }[] };

export const NAV: NavItem[] = [
  {
    label: "Features", href: "/features", items: [
      { label: "AI lesson drafting", href: "/features#drafting", help: "From a chapter to a draft lesson" },
      { label: "Mind maps", href: "/features#mind-maps", help: "See how the ideas connect" },
      { label: "Audio read-aloud", href: "/features#audio", help: "Listen along, sentence by sentence" },
      { label: "Flashcards and quizzes", href: "/features#practice", help: "Practice that comes back on time" },
      { label: "Study tutor", href: "/features#tutor", help: "Answers from the chapter only" },
      { label: "Teacher review", href: "/features#review", help: "Nothing goes out unchecked" },
    ],
  },
  { label: "Templates", href: "/templates" },
  { label: "For Schools", href: "/for-schools" },
  {
    label: "Solutions", href: "/solutions", items: [
      { label: "For teachers", href: "/solutions#teachers", help: "Prepare a lesson and check it" },
      { label: "For students", href: "/solutions#students", help: "Study offline in your language" },
      { label: "For school leaders", href: "/solutions#leaders", help: "Run it for the whole school" },
    ],
  },
  { label: "Pricing", href: "/pricing" },
  {
    label: "Resources", href: "/guides", items: [
      { label: "Getting started", href: "/guides#start", help: "Your first lesson, step by step" },
      { label: "Accessibility", href: "/guides#accessibility", help: "What helps which learner" },
      { label: "Help and FAQ", href: "/guides#faq", help: "Common questions" },
      { label: "Why it works", href: "/guides#research", help: "What the research says" },
    ],
  },
];

const SITE_PATHS = ["/welcome", "/contact", "/delete-account", ...NAV.map((n) => n.href)];

export const isSitePath = (path: string) => SITE_PATHS.includes(path);
