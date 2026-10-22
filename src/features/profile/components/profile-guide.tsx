import Link from "next/link";
import styles from "@/features/profile/components/profile-guide.module.css";

interface GuideEntry {
  readonly question: string;
  readonly answer: React.ReactNode;
}

interface GuideGroup {
  readonly title: string;
  readonly entries: readonly GuideEntry[];
}

// First version (2026-10-22): friends are still being finished; update this when they are.
const GUIDE: readonly GuideGroup[] = [
  {
    title: "The pages",
    entries: [
      {
        question: "What is each page for?",
        answer: (
          <ul>
            <li><Link href="/closet">Closet</Link>: every piece you own. Add one with a photo; the background is removed for you. Wishlist, beside it, keeps friends&rsquo; pieces you saved.</li>
            <li><Link href="/outfits">Compose</Link>: put pieces together in 2D or turn them in 360°, then save the look.</li>
            <li><Link href="/model">Model</Link>: your saved looks on a mannequin, front and back. Tilt the picture by dragging.</li>
            <li><Link href="/calendar">Calendar</Link>: what you wore each day, and what you plan to wear.</li>
            <li><Link href="/friends">Friends</Link>: your friends, requests, and looks you send each other.</li>
            <li>Profile: your name and bio, settings (privacy, blocks, sign-out), and this guide.</li>
          </ul>
        ),
      },
      {
        question: "What are the pieces marked Sample?",
        answer: "A few demo pieces and a look, added to a new account so there is something to try. They are yours like any other piece: edit them, use them, or delete them one by one.",
      },
      {
        question: "How does Try it on work?",
        answer: "On Model, pick a saved look and press Try it on. The mannequin is dressed piece by piece, which takes about a minute; the picture is kept, so the look opens with it next time. The back is made from the finished front. A bag or accessory is worn the way its kind is (a backpack on the back, a scarf round the neck), so choose its kind when you add it; accessories without a kind, and earrings, rings or watches, are left out. If a picture comes out wrong, Try on again makes a new one.",
      },
      {
        question: "What does Touch up do?",
        answer: "For a piece photographed on a hanger or held by clips: AI paints out the hanger and clips and fills in the fabric they covered. You compare both versions and choose which to keep.",
      },
    ],
  },
  {
    title: "Friends",
    entries: [
      {
        question: "How do I add a friend?",
        answer: (
          <>
            Copy your invite link on <Link href="/friends">Friends</Link> and send it. You become
            friends when they open it and accept. A new link stops the old one from working.
          </>
        ),
      },
      {
        question: "What can a friend see?",
        answer: "Your pieces and your saved looks, with the try-on pictures you already made. They can look but never change anything. Viewing your looks does not use your try-ons.",
      },
      {
        question: "What can a friend not see?",
        answer: (
          <>
            Pieces you hide from friends (the switch on a piece), and any look that includes one, since its picture
            would show it. Your calendar is never shared. Hidden pieces are listed under{" "}
            <Link href="/profile?section=settings">Settings</Link>.
          </>
        ),
      },
      {
        question: "Can I stop sharing with one friend?",
        answer: "Yes. Each friend has a switch for whether they may see your wardrobe; it changes only what that friend sees, and their sharing with you stays as they set it.",
      },
      {
        question: "How do suggested looks work?",
        answer: (
          <>
            A friend can put together a look from the pieces you share and send it to you. You save it to your
            looks or ignore it, on <Link href="/friends">Friends</Link>. The friend sees
            whether it is waiting, saved or not saved.
          </>
        ),
      },
      {
        question: "What does blocking do?",
        answer: "It ends the friendship, removes suggestions waiting between you, and stops either of you from asking again. They are not told; to them it looks as if you had left. Only you can lift it.",
      },
      {
        question: "Can people who are not my friends see my wardrobe?",
        answer: "No. Your wardrobe is shared only with friends you accepted. A link to one of your pieces opens only for you and for friends who can see it.",
      },
    ],
  },
];

// Profile → Guide: what each page does and the rules for friends, as questions and answers.
export function ProfileGuide() {
  return (
    <div className={styles.guide}>
      {GUIDE.map((group) => (
        <section key={group.title} aria-label={group.title}>
          <h2>{group.title}</h2>
          {group.entries.map((entry) => (
            <details key={entry.question}>
              <summary>{entry.question}</summary>
              <div className={styles.answer}>{entry.answer}</div>
            </details>
          ))}
        </section>
      ))}
    </div>
  );
}
