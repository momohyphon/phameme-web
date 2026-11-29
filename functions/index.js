const { onRequest } = require("firebase-functions/v2/https");
const fetch = require("node-fetch");
// [수정] defineSecret - API 키를 코드가 아닌 Firebase 비밀 저장소(Secret Manager)에서 꺼내 쓰는 함수
const { defineSecret } = require("firebase-functions/params");

// [수정] Gemini API 키 - 코드에 직접 쓰던 것을 비밀 저장소로 옮김
// 이유: 깃허브 저장소가 공개라서 키가 누구에게나 보이는 상태였음
// 값은 터미널에서 firebase functions:secrets:set GEMINI_KEY 로 한 번만 등록
const GEMINI_KEY = defineSecret("GEMINI_KEY");

// getAiPrice - 이미지 URL을 받아 Gemini API로 중고가 추정 후 반환하는 함수
exports.getAiPrice = onRequest(
  {
    cors: true,
    invoker: "public",
    // [수정] 이 함수가 GEMINI_KEY 비밀값을 쓸 수 있게 연결
    secrets: [GEMINI_KEY],
  },
  async (req, res) => {
    res.set("Access-Control-Allow-Origin", "*");
    res.set("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
    res.set("Access-Control-Allow-Headers", "Content-Type");

    if (req.method === "OPTIONS") {
      res.status(204).send("");
      return;
    }

    console.log("함수 진입 확인"); // 함수 실행 여부 확인
    console.log("req.body:", JSON.stringify(req.body)); // body 내용 확인

    try {
      const { imageUrl } = req.body;
      console.log("imageUrl 수신:", imageUrl); // 이미지 URL 확인용

      const imgRes = await fetch(imageUrl);
      const buffer = await imgRes.buffer();
      const base64 = buffer.toString("base64");
      const mimeType = imgRes.headers.get("content-type") || "image/jpeg";

      // [수정] 모델 gemini-2.0-flash → gemini-3.6-flash
      // 이유: gemini-2.0-flash는 2026-06-01에 종료돼서 호출하면 실패함 (AI 가격보기 오류의 원인)
      // GEMINI_KEY → GEMINI_KEY.value(): 비밀 저장소에서 실제 키 값을 꺼냄
      const geminiRes = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.6-flash:generateContent?key=${GEMINI_KEY.value()}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [{
              parts: [
                { text: "이 패션 아이템의 한국 중고 시세를 추정해줘. 반드시 최소금액 ~ 최대금액 형식으로만 답해줘. 예시: 30000 ~ 60000. 다른 설명은 절대 쓰지 마." },
                { inline_data: { mime_type: mimeType, data: base64 } },
              ],
            }],
          }),
        }
      );

      const data = await geminiRes.json();
      console.log("Gemini 응답:", JSON.stringify(data)); // Gemini 응답 전체 확인용
      const result = data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || "분석 불가";
      res.json({ price: result });

    } catch (err) {
      console.error("getAiPrice error:", err); // 에러 내용 확인용
      res.status(500).json({ price: "오류" });
    }
  }
);