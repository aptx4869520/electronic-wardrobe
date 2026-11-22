import Link from "next/link";
import { POINT_COST } from "@/features/credits/pricing";
import { GuideAccordion, type GuideGroup } from "@/features/profile/components/guide-accordion";
import { FREE_CHARACTER_SLOTS } from "@/features/profile/services/member-character";
import styles from "@/features/profile/components/profile-guide.module.css";

// What each picture step costs, read from the prices so the guide never drifts from them.
const COSTS: readonly (readonly [string, number])[] = [
  ["Each piece put on the mannequin (clothing, shoes, a bag)", POINT_COST.piece],
  ["Cutting out the finished look", POINT_COST.cutout],
  ["The back view", POINT_COST.turn],
  ["Each piece on your own photo", POINT_COST.photoStep],
  ["A photo added to your closet, cut out for you", POINT_COST.upload],
  ["Touch up: redrawing a photo as a studio packshot", POINT_COST.touchUpPackshot],
  ["Touch up: removing a hanger or clips", POINT_COST.touchUpRepair],
  ["A pixel character (your first one is free)", POINT_COST.character],
  ["One more place for saved pixel characters, kept for good", POINT_COST.characterSlot],
  ["A look already made, or a laid-on preview", 0],
];

// First version (2026-10-22): friends are still being finished; update this when they are.
const GUIDE: readonly GuideGroup[] = [
  {
    title: "Getting around",
    entries: [
      {
        question: "What is each page for?",
        answer: (
          <ul>
            <li><Link href="/closet">Closet</Link>: every piece you own. Add one with a photo (the background is removed for you, free) or just write it down and add the photo later. Wishlist, beside it, keeps things you want to buy (press Bought it and one becomes a piece, bought today) and friends&rsquo; pieces you saved.</li>
            <li><Link href="/outfits">Compose</Link>: put pieces together in 2D or turn them in 360°, then save the look.</li>
            <li><Link href="/model">Model</Link>: your saved looks on a mannequin, front and back.</li>
            <li><Link href="/calendar">Calendar</Link>: what you wore each day, and what you plan to wear.</li>
            <li><Link href="/packing">Packing</Link> (from Calendar): lists for a trip, from your own pieces, ticked off as you pack.</li>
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
        answer: "On Model, pick a saved look and press Try it on. The mannequin is dressed piece by piece, which takes about a minute; the picture is kept, so the look opens with it next time. The back is made from the finished front. A bag or accessory is worn the way its kind is (a backpack on the back, a scarf round the neck), so choose its kind when you add it; accessories without a kind, and earrings, rings or watches, are left out. If a picture comes out wrong, Try on again makes a new one. The mannequin is dressed from each piece's front photo, so a piece photographed flat and smoothed out, front facing up, comes out closest to its real shape.",
      },
      {
        question: "What does Touch up do?",
        answer: "For a piece photographed on a hanger or held by clips: AI paints out the hanger and clips and fills in the fabric they covered. You compare both versions and choose which to keep.",
      },
    ],
  },
  {
    title: "Pixel character",
    entries: [
      {
        question: "What is the pixel character?",
        answer: "A small pixel figure of you, drawn from one full-length photo, on your profile Overview. Friends see the one you are using beside your name. Choose a look first: Chibi (big head, standing, facing you) or My pose (slimmer, in the pose from your photo). The photo is sent to our image model to draw it and is not kept.",
      },
      {
        question: "Are my earlier characters kept?",
        answer: (
          <>
            Yes. Every character you make is saved beside the one in use. Press a saved one to use it; only you see the saved ones. You have {FREE_CHARACTER_SLOTS} places free. The <strong>+</strong> in the first empty place makes a new one.
          </>
        ),
      },
      {
        question: "What happens when every place is taken?",
        answer: `Nothing is ever deleted to make room. Making a new one waits until you delete a saved one (hover it and press ×, then Delete) or add a place: press the + after your saved characters, and it offers one more place for ${POINT_COST.characterSlot} point, yours for good.`,
      },
      {
        question: "What does a character cost?",
        answer: `Your first one is free; each one after costs ${POINT_COST.character} point. A drawing that fails gives the point back. Switching between saved ones and deleting them is free.`,
      },
    ],
  },
  {
    title: "Points & payments",
    entries: [
      {
        question: "What does each thing cost?",
        answer: (
          <>
            <dl className={styles.costs}>
              {COSTS.map(([what, points]) => (
                <div key={what}><dt>{what}</dt><dd>{points}</dd></div>
              ))}
            </dl>
            Your balance, passes and point packs are on <Link href="/plans">Points</Link>.
          </>
        ),
      },
      {
        question: "What if a picture fails?",
        answer: "Its points come back. A picture that finished is paid for, even if you choose not to keep it.",
      },
      {
        question: "How do passes work?",
        answer: `A pass (Standard, Plus or Pro) is one payment for a month or a year, and your card is never charged again. Each month of it fills your points up to the pass's amount, so unused points do not pile up; the Points page shows how much of this month you have used. Bought points never expire and are used after the pass's. Buy another month or year before it ends to add it after the time you have.`,
      },
      {
        question: "Which currency am I charged in?",
        answer: "New Taiwan dollars (NT$), whatever currency a price is shown in. Prices in other currencies are approximate; your card issuer converts the NT$ amount at its own rate.",
      },
    ],
  },
  {
    title: "Friends & privacy",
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
            would show it. Your calendar is never shared. Hidden pieces are listed in{" "}
            <Link href="/profile?section=settings&manage=hidden">Settings → Hidden from friends</Link>.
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
  return <GuideAccordion groups={GUIDE} />;
}
