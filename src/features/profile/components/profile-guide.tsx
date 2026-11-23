import Link from "next/link";
import { POINT_COST } from "@/features/credits/pricing";
import { GuideAccordion, type GuideGroup } from "@/features/profile/components/guide-accordion";
import { FREE_CHARACTER_SLOTS } from "@/features/profile/services/member-character";
import { getMessages } from "@/i18n/server";
import styles from "@/features/profile/components/profile-guide.module.css";

// Profile → Guide: what each page does and the rules for friends, as questions and answers.
// First version (2026-10-22): friends are still being finished; update this when they are. The words come
// from the dictionary in the visitor's language (owner, 2026-11-23); the links stay where the sentence has them.
export async function ProfileGuide() {
  const t = (await getMessages()).people.profile.guide;

  // What each picture step costs, read from the prices so the guide never drifts from them.
  const costs: readonly (readonly [string, number])[] = [
    [t.points.costs.piece, POINT_COST.piece],
    [t.points.costs.cutout, POINT_COST.cutout],
    [t.points.costs.turn, POINT_COST.turn],
    [t.points.costs.photoStep, POINT_COST.photoStep],
    [t.points.costs.upload, POINT_COST.upload],
    [t.points.costs.packshot, POINT_COST.touchUpPackshot],
    [t.points.costs.repair, POINT_COST.touchUpRepair],
    [t.points.costs.character, POINT_COST.character],
    [t.points.costs.slot, POINT_COST.characterSlot],
    [t.points.costs.free, 0],
  ];

  const groups: readonly GuideGroup[] = [
    {
      title: t.groups.around,
      entries: [
        {
          question: t.around.pagesQ,
          answer: (
            <ul>
              <li><Link href="/closet">{t.pageNames.closet}</Link>{t.around.pages.closet}</li>
              <li><Link href="/outfits">{t.pageNames.compose}</Link>{t.around.pages.compose}</li>
              <li><Link href="/model">{t.pageNames.model}</Link>{t.around.pages.model}</li>
              <li><Link href="/calendar">{t.pageNames.calendar}</Link>{t.around.pages.calendar}</li>
              <li><Link href="/packing">{t.pageNames.packing}</Link>{t.around.pages.packing}</li>
              <li><Link href="/friends">{t.pageNames.friends}</Link>{t.around.pages.friends}</li>
              <li>Profile{t.around.pages.profile}</li>
            </ul>
          ),
        },
        { question: t.around.sampleQ, answer: t.around.sampleA },
        { question: t.around.tryOnQ, answer: t.around.tryOnA },
        { question: t.around.touchUpQ, answer: t.around.touchUpA },
      ],
    },
    {
      title: t.groups.pixel,
      entries: [
        { question: t.pixel.whatQ, answer: t.pixel.whatA },
        {
          question: t.pixel.keptQ,
          answer: <>{t.pixel.keptBefore(FREE_CHARACTER_SLOTS)}<strong>+</strong>{t.pixel.keptAfter}</>,
        },
        { question: t.pixel.fullQ, answer: t.pixel.fullA(POINT_COST.characterSlot) },
        { question: t.pixel.costQ, answer: t.pixel.costA(POINT_COST.character) },
      ],
    },
    {
      title: t.groups.points,
      entries: [
        {
          question: t.points.costQ,
          answer: (
            <>
              <dl className={styles.costs}>
                {costs.map(([what, points]) => (
                  <div key={what}><dt>{what}</dt><dd>{points}</dd></div>
                ))}
              </dl>
              {t.points.balanceBefore}<Link href="/plans">{t.pageNames.points}</Link>{t.points.balanceAfter}
            </>
          ),
        },
        { question: t.points.failQ, answer: t.points.failA },
        { question: t.points.passQ, answer: t.points.passA },
        { question: t.points.currencyQ, answer: t.points.currencyA },
      ],
    },
    {
      title: t.groups.friends,
      entries: [
        {
          question: t.friends.addQ,
          answer: <>{t.friends.addBefore}<Link href="/friends">{t.pageNames.friends}</Link>{t.friends.addAfter}</>,
        },
        { question: t.friends.seeQ, answer: t.friends.seeA },
        {
          question: t.friends.notSeeQ,
          answer: (
            <>
              {t.friends.notSeeBefore}
              <Link href="/profile?section=settings&manage=hidden">{t.friends.notSeeLink}</Link>{t.friends.notSeeAfter}
            </>
          ),
        },
        { question: t.friends.stopQ, answer: t.friends.stopA },
        {
          question: t.friends.suggestQ,
          answer: <>{t.friends.suggestBefore}<Link href="/friends">{t.pageNames.friends}</Link>{t.friends.suggestAfter}</>,
        },
        { question: t.friends.blockQ, answer: t.friends.blockA },
        { question: t.friends.strangersQ, answer: t.friends.strangersA },
      ],
    },
  ];

  return <GuideAccordion groups={groups} />;
}
