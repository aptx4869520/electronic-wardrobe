import type { Metadata } from "next";
import Link from "next/link";
import { ContactLine, LegalPage } from "@/features/legal/components/legal-page";

export const metadata: Metadata = {
  title: "服務條款 — Electronic Wardrobe",
  description: "使用 Electronic Wardrobe、點數與方案的規則。",
};

// 服務條款中文版。內容須與英文版 /terms 一致；點數規則須與 Plans 頁相同（ADR 0082、0084）。
export default function TermsZhRoute() {
  return (
    <LegalPage language="zh" translation="/terms" eyebrow="條款" title="服務條款" other={{ href: "/privacy/zh", label: "隱私權政策" }}>
      <p>
        使用 Electronic Wardrobe（以下稱「本網站」）時適用本條款。建立帳號或使用本網站，即表示你同意本條款；
        如果不同意，請不要使用本網站。
      </p>

      <h2>你的帳號</h2>
      <ul>
        <li>一人一個帳號。請自行保管登入資訊，透過你的帳號進行的操作由你負責。</li>
        <li>請使用你能收信的真實 Email，我們會用它寄送登入連結、確認信與收據。</li>
        <li>你可以隨時停止使用，並要求刪除帳號（見<Link href="/privacy/zh">隱私權政策</Link>）。</li>
      </ul>

      <h2>你上傳的內容</h2>
      <ul>
        <li>你的照片與備註仍屬於你。你授權我們為了提供本網站服務而保存、處理這些內容，並顯示給你及你分享的好友。</li>
        <li>只上傳你有權使用的照片；上傳他人照片前請先取得對方同意。</li>
        <li>不得上傳違法、色情、仇恨或意圖傷害他人的內容，也不得利用本網站騷擾其他會員。</li>
        <li>違反上述規定時，我們可以移除內容或停用帳號。</li>
      </ul>

      <h2>AI 生成圖片</h2>
      <p>
        試穿圖、人台穿搭圖與像素角色由 AI 模型產生，只呈現大致的樣子，不代表實際的合身度、顏色或尺寸，也可能出錯。
        購買衣物時請不要只依據這些圖片判斷。
      </p>

      <h2>點數、方案與付款</h2>
      <ul>
        <li>部分功能需要點數。價格、各方案內容與每項功能的點數，都會在付款前顯示於 <Link href="/plans">Plans</Link> 頁面。</li>
        <li>以新台幣透過綠界（ECPay）收費，其他貨幣的價格僅供參考。</li>
        <li>方案是依你選擇的期間一次付清，不會自動續約。</li>
        <li>購買的點數不會過期。點數沒有現金價值，也不能轉移到其他帳號。</li>
        <li>功能執行失敗時，使用的點數會自動退回。</li>
        <li>
          點數與方案屬於付款後立即提供的線上服務。依《通訊交易解除權合理例外情事適用準則》，你在付款前勾選同意後，
          即不適用 7 日解除權（鑑賞期）。付款若有問題，<ContactLine language="zh" />，我們會協助處理。
        </li>
      </ul>

      <h2>服務提供</h2>
      <ul>
        <li>本網站依現況提供。我們盡力維持運作與資料安全，但無法保證服務永遠可用或沒有錯誤。</li>
        <li>我們可能調整或停止部分功能。若要關閉網站，會事先通知，讓你有時間保存需要的內容。</li>
        <li>在法律允許的範圍內，我們不對使用本網站造成的間接損失負責。</li>
      </ul>

      <h2>條款變更與準據法</h2>
      <p>
        我們可能更新本條款，並會修改頁首日期；重要變更會在網站上或以 Email 通知你。本條款以中華民國法律為準據法。
        中英文版本如有不一致，以中文版為準。有任何問題，<ContactLine language="zh" />。
      </p>
    </LegalPage>
  );
}
