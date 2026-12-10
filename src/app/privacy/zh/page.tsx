import type { Metadata } from "next";
import { ContactLine, LegalPage } from "@/features/legal/components/legal-page";

export const metadata: Metadata = {
  title: "隱私權政策 — Ordrobe",
  description: "Ordrobe 蒐集哪些資料、用途、協助處理的服務，以及如何刪除你的資料。",
};

// 隱私權政策中文版，依個人資料保護法第 8 條告知。內容須與英文版 /privacy 一致，修改時兩邊一起改。
export default function PrivacyZhRoute() {
  return (
    <LegalPage language="zh" translation="/privacy" eyebrow="隱私權" title="隱私權政策" other={{ href: "/terms/zh", label: "服務條款" }}>
      <p>
        Ordrobe（以下稱「本網站」）是一個個人經營的專案，協助你記錄衣物、搭配穿搭與試穿。
        本頁依《個人資料保護法》說明我們蒐集哪些資料、用途是什麼，以及你如何查詢或刪除。
      </p>

      <h2>蒐集的資料</h2>
      <ul>
        <li>
          <strong>帳號資料。</strong>你的 Email、你自行設定的密碼（由登入服務只以雜湊形式保存），以及你用
          Google 或 GitHub 登入時，對方提供的名稱與大頭貼。我們不向 Google 或 GitHub 要求其他資料。
        </li>
        <li>
          <strong>你新增的內容。</strong>衣物照片與資訊（種類、尺寸、顏色、價格、備註）、穿搭、行事曆、願望清單，
          以及你為了試穿或像素角色上傳的照片。
        </li>
        <li><strong>為你產生的內容。</strong>試穿圖、人台穿搭圖與像素角色。</li>
        <li><strong>好友。</strong>好友名單、邀請、封鎖紀錄，以及彼此推薦的穿搭。</li>
        <li><strong>推薦碼。</strong>你自己的推薦碼，以及你註冊時用了誰的推薦碼。對方只看得到有幾個人用過，看不到是誰。</li>
        <li>
          <strong>點數與付款。</strong>點數紀錄、方案，以及每筆付款的訂單編號、金額與結果。信用卡資料直接輸入在綠界
          （ECPay）頁面，我們不會看到也不會保存。
        </li>
        <li>
          <strong>安全紀錄。</strong>新帳號建立時，我們保存網路位址經單向處理後的值（不是位址本身），只用來計算過去一天內的註冊次數，
          之後清除，以防止大量註冊。
        </li>
      </ul>

      <h2>使用目的</h2>
      <ul>
        <li>提供衣櫃服務：顯示衣物與穿搭、產生試穿圖、同步你的帳號。</li>
        <li>讓你選擇的好友看到你分享給他們的內容。</li>
        <li>處理付款、維持點數正確，並寄送收據。</li>
        <li>寄送登入所需的信件：確認連結、登入連結與重設密碼。</li>
        <li>維護網站安全，防止濫用。</li>
      </ul>
      <p>
        我們不販售你的資料、不放廣告，也不拿你的照片訓練 AI 模型。網站上沒有分析或追蹤程式。
        資料只在提供本網站服務期間、於上述目的範圍內利用。
      </p>
      <p>
        為了維護服務，網站管理員可以查看帳號清單：名稱與頭像、電子郵件、建立與最後登入時間、登入方式、衣物件數、點數與 VIP，以及註冊時用了誰的推薦碼。
        管理員無法透過這份清單看到你的照片或衣物內容。
      </p>

      <h2>協助處理資料的服務</h2>
      <p>以下服務負責部分工作，只會取得完成該工作所需的資料：</p>
      <ul>
        <li><strong>Supabase</strong>：帳號與登入、資料庫及照片儲存。</li>
        <li><strong>Vercel</strong>：網站主機。它也會告訴我們你所在的國家，只用來以你的貨幣顯示參考價格。</li>
        <li><strong>Cloudflare Turnstile</strong>：登入表單上的真人驗證。</li>
        <li><strong>Replicate</strong> 與 <strong>FASHN</strong>：用來去背、產生試穿圖與繪製像素角色的 AI 模型，會收到每次處理所需的照片。</li>
        <li><strong>綠界科技（ECPay）</strong>：信用卡等付款。</li>
        <li><strong>Resend</strong>：寄送本網站的信件。</li>
        <li><strong>Google</strong> 與 <strong>GitHub</strong>：只在你選擇用它們登入時。</li>
      </ul>
      <p>部分服務位於台灣以外，因此你的資料可能在其他國家處理。</p>

      <h2>Cookie 與瀏覽器儲存</h2>
      <p>
        我們用 Cookie 維持你的登入狀態，以及在註冊過程中記住你輸入的推薦碼（最多一小時）。網站也會在你的瀏覽器記住一些小事，例如哪些通知你已經看過。
        Cloudflare Turnstile 可能為真人驗證設定它自己的 Cookie。
      </p>

      <h2>保存期間</h2>
      <ul>
        <li>帳號與你新增的內容，保存到你刪除它們或要求刪除帳號為止。</li>
        <li>用來產生像素角色的照片只使用一次，不會保存。</li>
        <li>付款紀錄依法令規定的會計保存期間保存。</li>
      </ul>

      <h2>你的權利</h2>
      <p>
        你隨時可以自行刪除衣物、穿搭與照片。依《個人資料保護法》第 3 條，你可以查詢、閱覽或要求複本、補充或更正、
        要求停止蒐集、處理或利用，以及要求刪除你的個人資料；如需行使這些權利或刪除整個帳號，<ContactLine language="zh" />，
        我們會在 30 天內回覆。你可以自由選擇是否提供資料，但不提供 Email 就無法建立帳號。
      </p>

      <h2>兒童</h2>
      <p>本網站不適合 13 歲以下兒童使用，我們也不會在知情的情況下蒐集他們的資料。</p>

      <h2>政策變更</h2>
      <p>本政策若有修改，我們會更新頁首日期；重要變更會在網站上或以 Email 通知你。中英文版本如有不一致，以中文版為準。</p>
    </LegalPage>
  );
}
