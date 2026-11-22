# 提案：免費方案的衣物照片整理

狀態：研究完成，待擁有者決定（2026-11-22）。只做研究，未修改程式。

## 要解決的問題

擁有者採用分層做法：免費方案＝會員上傳照片、瀏覽器壓縮、以統一卡片框呈現；付費方案＝AI 商品圖（packshot）。目標是讓免費上傳也盡量整潔，最好能有「授權允許商業閉源使用、每張零成本」的去背。若沒有符合條件的選項，就提出其他讓照片看起來整齊的方法。

判斷標準（依重要性）：

1. 授權：程式碼「和」權重都必須允許商業、閉源使用，且不需公開本專案原始碼。
2. 每張成本：零，或接近零且有上限。
3. 手機體驗：模型下載量、首次執行時間、記憶體。
4. 衣物照片的品質。

## 目前的實作（已讀程式碼確認）

```
瀏覽器                                   伺服器（Vercel）                        Supabase Storage
preparePhoto()                           beginGarmentImageUpload                garment-images bucket
 ├ createImageBitmap（套用 EXIF 方向）     └ createSignedUploadUrl(key) ────────► 單次上傳網址
 ├ 最長邊 ≤ 2048 px                                                              
 └ JPEG 0.86（去除 EXIF/GPS）  ── PUT ─────────────────────────────────────────► source.jpg（暫存）
                                         finalizeGarmentImageUpload
                                          ├ 驗證位元組、每日上限 60 張
                                          ├ remover（Replicate 851-labs 去背；或 FASHN packshot，扣 3 點）
                                          │   失敗 → processPhoto()：原照片置中於透明正方形畫布
                                          ├ sharp → display.webp（1280 px 正方形，q86，含 alpha）
                                          └ 刪除暫存 source ───────────────────► display.webp、depth.png
```

- 瀏覽器端：`src/features/media/client/prepare-photo.ts`（2048 px、JPEG 0.86）。
- 上傳：`src/lib/server/media/supabase-media-object-store.ts`（`createSignedUploadUrl`）。
- 伺服器處理：`src/features/media/services/garment-image-upload.ts`、`src/lib/server/media/garment-image-processing.ts`（`processPhoto`、`toSquareWebp`，`DISPLAY_IMAGE_MAX_EDGE = 1280`）。
- 去背供應商：`src/lib/server/media/replicate-background-remover.ts`（`851-labs/background-remover`，ADR 0011 選定）。
- 拍照指引：`src/features/garments/components/photo-guide-example.tsx`（正面拍、完整入鏡、素色對比背景、柔和光線）。

重要事實：**現在每張上傳其實已經在伺服器去背**，用的是 Replicate 上的 `851-labs/background-remover`，模型頁標示約 US$0.0004／張（[模型頁](https://replicate.com/851-labs/background-remover)：「approximately $0.00040 to run…2500 runs per $1」，T4 GPU，通常 2 秒內完成）。依 ADR 0082 第 4 點，一般照片的去背不扣點數，只受每日 60 張限制。也就是說，免費方案目前已經「接近零成本、但不是零」地拿到去背。

另外發現一個文件與程式不一致：`docs/MEDIA_ARCHITECTURE.md`「Image preprocessing policy」寫的是瀏覽器端「最長邊 2400 px、WebP 約 0.82」，但程式碼是 2048 px、JPEG 0.86。實作時應以程式為準並更新文件。

## 1. 瀏覽器端去背選項

| 選項 | 程式碼授權 | 權重授權 | 商業閉源可用？ | 下載量 | 衣物品質 | 手機 |
|---|---|---|---|---|---|---|
| `@imgly/background-removal` 1.7.0 | **AGPL-3.0**（npm tarball 內 LICENSE.md 已讀） | 未個別說明（IS-Net 系） | **否**。AGPL 會要求公開與之結合的程式；README 寫「contact support@img.ly … other licensing options」，商業授權價格未公開 | 約 40 MB（quint8）／80 MB（fp16，預設） | 未驗證 | 可用但下載重 |
| BRIA RMBG-1.4（transformers.js） | 不適用 | `bria-rmbg-1.4`，「Creative Commons license for non-commercial use」 | **否**，「Commercial use is subject to a commercial agreement with BRIA」 | 44.4 MB（quantized）／88 MB（fp16）／176 MB | 業界常用，未在衣物上驗證 | 可行 |
| BRIA RMBG-2.0 | 不適用 | **CC BY-NC 4.0** | **否**（需購買授權或用 BRIA API） | 更大 | — | — |
| BiRefNet / BiRefNet_lite | MIT（LICENSE 已讀，Copyright 2024 ZhengPeng） | HF 標 MIT | **灰色地帶**（見下方「訓練資料問題」） | lite ONNX：224 MB fp32／115 MB fp16 | 公認品質佳；衣物未驗證 | 太重，不實際 |
| IS-Net（DIS） | Apache-2.0 | 未個別說明 | **灰色地帶**（訓練於 DIS5K） | 約 40–170 MB | 未驗證 | 偏重 |
| BEN2 base | — | HF 標 MIT | **灰色地帶**：卡片寫「trained on the DIS5k and our 22K proprietary segmentation dataset」 | 94.6M 參數 | 未驗證 | 偏重 |
| U²-Net / U²-Netp | Apache-2.0（repo 標示） | 未個別說明 | 較可能可用，但權重授權與訓練資料（DUTS）授權**未驗證** | u2net 176.3 MB／u2netp 4.7 MB | u2netp 品質明顯較差（一般認知，未驗證） | u2netp 很輕 |
| MODNet | Apache-2.0（含 models） | 同左 | 可 | 約 25 MB（未驗證） | **只做人像**，不適合衣物 | — |
| MediaPipe Selfie Segmentation | Apache-2.0 | — | 可 | 小 | **只做人**，不適合衣物 | 快 |
| **MediaPipe Interactive Segmenter（MagicTouch）** | `@mediapipe/tasks-vision` 1.2.3，Apache-2.0（npm 已查） | Apache-2.0（依[模型卡](https://huggingface.co/litert-community/MediaPipe-InteractiveSegmenter-MagicTouch)所引 Google 原始模型卡） | **可**，目前查到授權最乾淨的瀏覽器選項 | 30.5 MB（encoder 28.3 + decoder 2.3） | 需要一個點擊點；可對「任意物件」分割，衣物品質**未驗證** | CPU/GPU 皆可 |
| OpenCV.js GrabCut（傳統演算法） | Apache-2.0（OpenCV 4.5 起，未重新核對） | 無權重 | 可 | 約 8–10 MB（估計） | 素色背景時尚可，複雜背景差（一般認知） | 可行但慢 |

### 訓練資料問題（重要）

BiRefNet、IS-Net、BEN2 的權重本身標 MIT／Apache，但都用 DIS5K 訓練。[DIS5K Terms of Use](https://github.com/xuebinqin/DIS/blob/main/DIS5K-Dataset-Terms-of-Use.pdf)（PDF 已讀）第 2 點寫明資料集僅供非商業研究或教育用途，「Without permission from the original authors, commercial use of this dataset is prohibited even after copying, editing, processing or any operations」。

「用受限資料集訓練出來的權重是否受該條款約束」在法律上沒有定論，這屬於**未證實／需法律判斷**的項目。對收費的閉源商業產品，保守做法是把這些權重視為「有風險」，而不是「已確認可用」。這也連帶影響目前的 851-labs 模型：它包裝 `transparent-background`（InSPyReNet），程式碼是 MIT，但 InSPyReNet 預訓練權重的授權與訓練資料**本次未查到**（[InSPyReNet repo](https://github.com/plemeri/InSPyReNet) 頁面未說明，只指向 model_zoo）。這是 ADR 0011 的既有風險，建議另外補查。

### 手機效能

- WebGPU 已在 Safari 26（iOS 26）預設開啟，Chrome、Edge、Firefox 也支援（[web.dev](https://web.dev/blog/webgpu-supported-major-browsers)）。舊版 iOS 會退回 WASM，速度慢很多。transformers.js 在 iOS 26 的實際表現**未驗證**。
- 每位會員第一次使用要下載 30–115 MB 模型。行動網路下這會明顯拖慢第一次上傳，也會增加 iOS 記憶體不足而重載分頁的風險。

## 2. 伺服器端「接近零」的選項

| 選項 | 每張成本 | 授權風險 | 備註 |
|---|---|---|---|
| **Replicate `851-labs/background-remover`（現行）** | 約 US$0.0004（模型頁）；ADR 0011 記錄約 US$0.00047 | 程式 MIT；權重未查（見上） | 已實作、已上線；不扣點數，每日 60 張上限 |
| Cloudflare Images `segment=foreground` | 每月前 5,000 次免費，之後 US$0.50／1,000 次（[定價](https://developers.cloudflare.com/images/pricing/)） | 背後使用 BiRefNet（[文件](https://developers.cloudflare.com/images/transform-images/transform-via-url/#segment)）；由 Cloudflare 以服務形式提供，模型授權責任如何分擔**未驗證** | 需要 Cloudflare zone 並設定允許的來源（Supabase 網域）；超過免費額度且未付費會回 9422 錯誤 |
| 自架 rembg（Python，MIT） | GPU／CPU 主機月費，不是每張計費 | 依選用模型；README 寫「Model weights carry their own licenses」，預設 bria-rmbg 需付費 | Vercel 不適合跑；要另外維運一台機器，對單人專案成本不划算 |
| Vercel Function 內跑 ONNX | 只有 CPU 時間 | 依模型 | 函式大小與記憶體限制，加上 100 MB 以上的模型，不實際（推論，未實測） |

用量粗估（估計值）：1,000 位會員、每人每月上傳 30 張 → 30,000 張 × US$0.0004 ≈ **每月 US$12**。Cloudflare 同量約 (30,000 − 5,000) × 0.0005 ≈ US$12.5，兩者差不多，但 Cloudflare 要多搭一層基礎設施。

## 3. 不用 AI 也能讓照片整齊的方法

整齊感主要來自「框一致」，而不是「每張都完美去背」。下列方法授權零風險、每張零成本：

| 方法 | 效果 | 成本／風險 | 與現有程式的關係 |
|---|---|---|---|
| 統一卡片框：固定比例（1:1 或 4:5）、相同內距、同一個中性底色（例如暖灰紙色）、圓角、淡陰影 | 最大。格線一致，就算背景不同也像同一套 | 只有 CSS | `toSquareWebp` 已做正方形加透明邊距；卡片底色由前端決定 |
| 上傳後讓會員裁切與旋轉（固定比例裁切框） | 消除歪斜與多餘背景 | 多一個步驟 | 新增；可在 `preparePhoto` 前做 |
| **素色背景色鍵自動裁切／置中**：取影像邊框的顏色當背景色，標出與它差異大的像素，做形態學閉運算後取最大區塊 → 得到外框 → 置中裁切 | 自動置中，裁掉多餘背景 | 純演算法，sharp 或 canvas 可做；素色背景才可靠 | 搭配現有「素色對比背景」指引，命中率最高 |
| 同一方法延伸成「粗略去背」：遮罩邊緣羽化後換成卡片底色 | 素色背景時接近去背效果 | 背景不素時要能自動放棄，退回原照片 | 可作為 Replicate 失敗時的退路，也可作為「零成本模式」 |
| 輕度色彩校正：自動色階（`sharp.normalise()`）＋輕微白平衡 | 暗、偏黃的照片變乾淨 | **會改變衣物顏色**。衣櫃需要顏色準確，只能做很輕的調整並保留原檔 | sharp 已在伺服器端 |
| 拍照指引：拍攝前顯示好／壞範例；之後可做相機取景框疊加（衣架或平鋪輪廓） | 從源頭提高品質，也提高色鍵與 AI 的成功率 | 取景框要改用 `getUserMedia` 自訂相機，工作量中等 | `photo-guide-example.tsx` 已有範例圖 |
| 平鋪（flat-lay）指引：放在素色床單或地板上、正上方拍 | 透視一致，最容易色鍵 | 無 | 指引中已有「Straight above」 |
| 品質提示：太暗、太模糊、主體太小時提醒重拍（亮度直方圖、拉普拉斯變異數） | 減少爛照片進到衣櫃 | 純前端運算 | 新增 |
| 載入時用主色作佔位底色 | 列表載入時視覺一致 | 低 | 新增 |

## 4. 儲存與壓縮建議

建議沿用目前的兩段式：瀏覽器負責縮小，以節省上傳時間；伺服器的 sharp 負責最終輸出，並作為唯一的驗證者。

| 階段 | 建議 | 每張大小（估計） |
|---|---|---|
| 瀏覽器上傳（暫存，處理完即刪） | 最長邊 2048 px、JPEG 0.85（現行設定；JPEG 的 `toBlob` 相容性最好） | 約 0.3–1 MB（估計；樣本 600×800 圖放大後 JPEG 為 190–300 KB，真實手機照片紋理更多，會更大） |
| 顯示圖 `display.webp`（長期儲存） | 1280 px 正方形、WebP q 80–86（現行 q86） | 約 50–250 KB（估計；樣本圖 1280 q86 實測 45–83 KB，真實照片應較大） |
| 若想再省 | 1024 px、WebP q80 | 樣本實測 26–49 KB；真實照片估計 40–150 KB |

容量粗估（估計值）：1,000 位會員 × 每人 50 件 × 正反兩面 × 約 200 KB（含 depth.png）≈ 20 GB。在 Supabase Pro 方案含的 100 GB 以內；超量每 GB US$0.0213（[Supabase 定價](https://supabase.com/docs/guides/storage/management/pricing)）。真正的費用壓力會先出現在流量（egress），本次未查。

## 建議

### 主要建議：免費方案沿用現有伺服器去背，加上零成本的整齊層

1. **免費方案繼續用 Replicate 851-labs 去背**（已上線、約 US$0.0004／張、每日 60 張上限）。它不是零成本，但有上限且很低，免費方案也能得到乾淨外觀。付費方案的差異保持在「AI 重繪商品圖（packshot）」，而不是「有沒有去背」。
2. **補上零成本的整齊層**，作為去背失敗時的退路，也讓所有照片視覺一致：統一卡片框與中性底色、素色背景色鍵自動置中（失敗則保持原樣）、品質提示、強化拍照指引。
3. **補查 851-labs 背後 InSPyReNet 權重的授權與訓練資料**，並寫入 DECISIONS／ADR。

這個建議成立的條件：

- 擁有者接受「每張約 US$0.0004、有每日上限」算是可以接受的成本。
- InSPyReNet 權重的授權查核沒有發現商業限制。
- Replicate 持續提供該模型（目前已鎖定版本）。

### 如果擁有者堅持「每張零成本」

就不採用自動 AI 去背，改用：

1. 上面的零成本整齊層（卡片框、色鍵自動置中與粗略去背、指引、品質提示）。
2. 可選：做一個 **MediaPipe Interactive Segmenter（MagicTouch，Apache-2.0、30.5 MB）** 的小型實驗。預設在照片中心點一下，讓會員可以再點一下修正。先拿 20 張真實衣物照片評估品質與手機速度，再決定要不要上線。

不建議的選項：@imgly（AGPL）、RMBG-1.4／2.0（非商業）。BiRefNet、IS-Net、BEN2 有 DIS5K 訓練資料的法律灰色地帶，在瀏覽器又太重，也不建議。

### 最強的反方論點

「免費方案也去背，會讓付費方案的價值變少。」這點成立的前提是：會員主要因為「去背」而付費。依目前設計，付費的價值是「AI 重繪成商品圖」（姿態攤平、光線統一），與單純去背的差距仍然明顯。如果擁有者確實想用去背作為付費誘因，那就讓免費方案只有零成本整齊層，Replicate 去背保留給付費方案。這同時也是成本最低的方案。

## 下一步（待擁有者決定後）

1. 擁有者選擇「免費也去背」或「免費只做整齊層」→ 在 `DECISIONS.md` 新增一筆，並寫 ADR。
2. 補查 InSPyReNet model zoo 的授權 → 預期找到權重授權與訓練資料；查不到就把它列為已知風險。
3. 實作色鍵自動置中：放在 `src/lib/server/media/garment-image-processing.ts` 的 `processPhoto` 路徑，先用 `public/photo-guides/` 與真實照片測試 → 預期素色背景能正確裁切；失敗時先檢查邊框取色與門檻值。
4. 修正 `docs/MEDIA_ARCHITECTURE.md` 的壓縮規格，與 `prepare-photo.ts` 一致。

## 未驗證項目

- 所有模型在「衣物照片」上的實際品質（本次沒有實測任何去背模型）。
- InSPyReNet（851-labs 背後）權重的授權與訓練資料。
- 用 DIS5K 訓練的權重在法律上是否受資料集條款約束。
- U²-Net 權重與 DUTS 資料集的授權。
- Cloudflare 以服務形式提供 BiRefNet 時，授權責任如何分擔。
- transformers.js／MediaPipe 在 iOS 26 Safari 的實際速度與記憶體。
- 真實手機照片的壓縮後大小（表中數字以 600×800 樣本圖量測再推估）。
- Safari 對 `canvas.toBlob('image/webp')` 的支援（因此建議上傳維持 JPEG）。
- OpenCV.js 的大小與 GrabCut 品質。

## 來源

- @imgly/background-removal：<https://github.com/imgly/background-removal-js>；npm registry 1.7.0 的 LICENSE.md（AGPL-3.0）與 README（模型 40／80 MB）。
- RMBG-1.4：<https://huggingface.co/briaai/RMBG-1.4>；ONNX 檔案大小：<https://huggingface.co/briaai/RMBG-1.4/tree/main/onnx>
- RMBG-2.0：<https://huggingface.co/briaai/RMBG-2.0>
- BiRefNet：<https://github.com/ZhengPeng7/BiRefNet>、<https://raw.githubusercontent.com/ZhengPeng7/BiRefNet/main/LICENSE>、<https://huggingface.co/ZhengPeng7/BiRefNet_lite>、<https://huggingface.co/onnx-community/BiRefNet_lite-ONNX/tree/main/onnx>
- DIS／IS-Net 與 DIS5K 條款：<https://github.com/xuebinqin/DIS>、<https://github.com/xuebinqin/DIS/blob/main/DIS5K-Dataset-Terms-of-Use.pdf>
- U²-Net：<https://github.com/xuebinqin/U-2-Net>
- MODNet：<https://github.com/ZHKKKe/MODNet>
- BEN2：<https://huggingface.co/PramaLLC/BEN2>
- rembg：<https://github.com/danielgatis/rembg>
- transparent-background／InSPyReNet：<https://github.com/plemeri/transparent-background>、<https://github.com/plemeri/InSPyReNet>
- MediaPipe Interactive Segmenter：<https://developers.google.com/edge/mediapipe/solutions/vision/interactive_segmenter>、<https://huggingface.co/litert-community/MediaPipe-InteractiveSegmenter-MagicTouch>
- npm registry：`@huggingface/transformers` 4.3.2（Apache-2.0）、`onnxruntime-web` 1.31.1（MIT）、`@mediapipe/tasks-vision` 1.2.3（Apache-2.0）
- Replicate 851-labs：<https://replicate.com/851-labs/background-remover>
- Cloudflare Images：<https://developers.cloudflare.com/images/transform-images/transform-via-url/#segment>、<https://developers.cloudflare.com/images/pricing/>、<https://developers.cloudflare.com/images/transform-images/>
- Supabase Storage 定價：<https://supabase.com/docs/guides/storage/management/pricing>
- WebGPU 支援：<https://web.dev/blog/webgpu-supported-major-browsers>
- 專案內：ADR 0011（去背方案比較）、ADR 0082（點數規則第 4 點）
