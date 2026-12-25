import type { LessonSpeaker } from "@/lib/types";

/** Priya Menon and Ravi, the two people of every audio lesson. The learner app has the same drawings. */
export const SPEAKER_COLOUR: Record<LessonSpeaker, string> = { teacher: "#ffd257", student: "#8fd0ff" };

const ART: Record<LessonSpeaker, React.ReactNode> = {
  teacher: (
    <svg viewBox="0 0 120 120" aria-hidden="true" focusable="false"><circle cx="60" cy="60" r="60" fill="#ffd257"/><path d="M60 0a60 60 0 0 1 0 120q34-60 0-120z" fill="#f5b733"/>
      <circle cx="60" cy="18" r="13" fill="#1f100c"/><path d="M28 62q-4-42 32-42t32 42q2 22-6 32H34q-8-10-6-32z" fill="#2c1711"/>
      <path d="M14 120q2-26 34-30h24q32 4 34 30z" fill="#0b7d63"/><path d="M50 76h20v16q-10 12-20 0z" fill="#a9683f"/><path d="M72 90q32 4 34 30H84q4-18-20-24z" fill="#075a47"/><path d="M34 93l40 27H58L26 98z" fill="#ff8b5c"/>
      <ellipse cx="60" cy="59" rx="23" ry="27" fill="#c98a5e"/><path d="M62 32q21 2 21 27t-21 27q14-26 0-54z" fill="#b8784d"/><path d="M36 58q-2-28 24-28 26 0 24 28-6-16-22-21-16 5-26 21z" fill="#2c1711"/>
      <circle cx="50" cy="60" r="3.2" fill="#23120d"/><circle cx="70" cy="60" r="3.2" fill="#23120d"/><g fill="none" stroke="#fff6dd" strokeWidth="2.6"><circle cx="50" cy="60" r="8.500"/><circle cx="70" cy="60" r="8.500"/><path d="M58.500 59q1.500-1.500 3 0"/></g><path d="M51 74q9 8 18 0" fill="none" stroke="#6d2c1b" strokeWidth="3" strokeLinecap="round"/></svg>
  ),
  student: (
    <svg viewBox="0 0 120 120" aria-hidden="true" focusable="false"><circle cx="60" cy="60" r="60" fill="#8fd0ff"/><path d="M60 0a60 60 0 0 1 0 120q34-60 0-120z" fill="#62b2ee"/>
      <path d="M16 120q2-24 32-28h24q30 4 32 28z" fill="#fff"/><path d="M72 92q30 4 32 28H84q2-18-18-24z" fill="#d5e2f5"/><path d="M50 78h20v15q-10 12-20 0z" fill="#8f5530"/><path d="M46 90l14 12 14-12 6 8-14 14-6-6-6 6-14-14z" fill="#eef4fd"/><path d="M55 103h10l4 17H51z" fill="#2b3f9e"/>
      <circle cx="36" cy="62" r="6" fill="#b4764a"/><circle cx="84" cy="62" r="6" fill="#9c6139"/><ellipse cx="60" cy="60" rx="24" ry="26" fill="#bd7d50"/><path d="M62 34q22 2 22 26t-22 26q14-24 0-52z" fill="#a86b41"/>
      <path d="M34 56q-6-36 24-36 34-4 28 36-4-10-10-14-16 4-30-4-8 6-12 18z" fill="#21140f"/><path d="M46 51q5-4 10-1M65 50q5-3 10 1" fill="none" stroke="#21140f" strokeWidth="2.600" strokeLinecap="round"/>
      <circle cx="51" cy="60" r="3.400" fill="#23120d"/><circle cx="70" cy="60" r="3.400" fill="#23120d"/><path d="M50 71q10 2 20 0-2 10-10 10t-10-10z" fill="#fff" stroke="#6d2c1b" strokeWidth="2.400" strokeLinejoin="round"/></svg>
  ),
};

export const LessonFace = ({ who }: { who: LessonSpeaker }) => <span className="ls-face">{ART[who]}</span>;
