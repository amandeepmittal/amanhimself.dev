export interface App {
  name: string;
  tagline: string;
  href: string;
  icon: string;
}

export const APPS: App[] = [
  {
    name: 'Last Time I',
    tagline: 'Track what matters, forget nothing.',
    href: '/lasttimei/',
    icon: '/lasttimei-icon.png'
  },
  {
    name: 'RHT: Reading Habit Tracker',
    tagline: 'One tap a day. A reading life you can see.',
    href: '/rht/',
    icon: '/rht-icon.png'
  },
  {
    name: 'SkillsBar',
    tagline:
      'Browse and manage Claude Code and Codex skills from the macOS menu bar.',
    href: '/skillsbar/',
    icon: '/skillsbar-icon.png'
  }
];
