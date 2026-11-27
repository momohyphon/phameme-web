import { useNavigate, useLocation } from "react-router-dom";
import { useEffect, useState } from "react";
import { auth, db } from "../firebase";
// signOut - 하단 바에서 로그아웃 처리하기 위해 필요
import { onAuthStateChanged, signOut } from "firebase/auth";
import { collection, query, where, onSnapshot } from "firebase/firestore";

function BottomNav() {
  const navigate = useNavigate();
  const location = useLocation();
  // 하단 바가 위아래로 살짝 떠다니는 효과 on/off
  const [float, setFloat] = useState(false);
  // 네온 색상 배열 - 2초마다 순환
  const neonColors = ["#7C3AED", "#EC4899", "#F97316", "#3B82F6", "#10B981"];
  // 현재 네온 색상 인덱스
  const [colorIndex, setColorIndex] = useState(0);
  // 읽지 않은 메시지 수 - Chat 버튼 위에 표시
  const [unreadCount, setUnreadCount] = useState(0);
  // 현재 로그인한 유저 - null이면 비로그인 (Login / Logout 글자 전환용)
  const [currentUser, setCurrentUser] = useState(null);

  // 0.8초마다 떠다니는 효과 전환
  useEffect(() => {
    const interval = setInterval(() => {
      setFloat((prev) => !prev);
    }, 800);
    return () => clearInterval(interval);
  }, []);

  // 네온 색상 2초마다 순환
  useEffect(() => {
    const interval = setInterval(() => {
      setColorIndex((prev) => (prev + 1) % neonColors.length);
    }, 2000);
    return () => clearInterval(interval);
  }, []);

  // 로그인 상태 감지 + 읽지 않은 메시지 수 실시간 구독
  useEffect(() => {
    const unsubscribeAuth = onAuthStateChanged(auth, (user) => {
      // 로그인 상태 저장 - Login / Logout 글자 표시용
      setCurrentUser(user);

      if (!user) {
        setUnreadCount(0);
        return;
      }

      // chats 컬렉션에서 내가 참여한 채팅방 실시간 구독
      const q = query(
        collection(db, "chats"),
        where("participants", "array-contains", user.uid),
      );

      const unsubscribeChats = onSnapshot(q, (snapshot) => {
        let count = 0;
        snapshot.docs.forEach((d) => {
          const data = d.data();
          // unreadBy 배열에 내 uid가 있으면 읽지 않은 메시지로 처리
          if (data.unreadBy && data.unreadBy.includes(user.uid)) {
            count++;
          }
        });
        setUnreadCount(count);
      });

      return () => unsubscribeChats();
    });
    return () => unsubscribeAuth();
  }, []);

  // 로그인/로그아웃 버튼 클릭 처리
  // 로그인 상태면 로그아웃 후 홈으로, 비로그인이면 로그인 페이지로
  const handleAuth = async () => {
    if (currentUser) {
      await signOut(auth);
      navigate("/");
    } else {
      navigate("/login");
    }
  };

  // 현재 적용할 네온 색상
  const currentColor = neonColors[colorIndex];
  // 채팅방 화면에서는 하단 바 숨김 (메시지 입력창과 겹치지 않게)
  if (location.pathname.startsWith("/chatroom")) return null;

  return (
    <>
      <div style={{ backgroundColor: "white" }}>
        {/* 탭 카드 - z-50으로 사진 위에 표시 */}
        <div
          className="fixed left-1/2 -translate-x-1/2 w-full max-w-lg px-4 z-50"
          style={{ bottom: "2rem", backgroundColor: "white" }}
        >
          <div
            style={{
              transform: float ? "translateY(-3px)" : "translateY(0px)",
              transition: "transform 0.8s ease-in-out",
              borderColor: currentColor,
            }}
            className="flex justify-around items-center bg-white border-2 rounded-2xl px-4 py-2 shadow-2xl"
          >
            {/* Home */}
            <button
              onClick={() => navigate("/")}
              style={{ color: currentColor }}
              className="flex-1 text-center"
            >
              <span className="text-xs">Home</span>
            </button>

            {/* Chat - ChatList로 연결 + 읽지 않은 메시지 수 표시 */}
            <button
              onClick={() => navigate("/chatlist")}
              style={{ color: currentColor }}
              className="flex-1 text-center relative"
            >
              <span className="relative inline-block">
                <span className="text-xs">Chat</span>
                {/* 읽지 않은 메시지 수 - 0보다 클 때만 표시 */}
                {unreadCount > 0 && (
                  <span
                    style={{ backgroundColor: currentColor, color: "white" }}
                    className="absolute -top-2 -right-0 text-xs font-bold rounded-full w-4 h-4 flex items-center justify-center"
                  >
                    {unreadCount}
                  </span>
                )}
              </span>
            </button>

            {/* Saved 탭 - 헤더에서 뺀 하트(선호상품) 자리
                아직 찜 페이지가 없어서 누르면 "준비 중" 알림
                flex-1: 5칸이 폭을 똑같이 나눠 가져서 360px 폰에서도 넘치지 않음 */}
            <button
              onClick={() => alert("Saved는 준비 중입니다.")}
              style={{ color: currentColor }}
              className="flex-1 text-center"
            >
              {/* [수정] 하트를 글자 오른쪽으로: Saved 글자를 svg보다 앞에 둠
                  inline-flex items-center: 글자와 하트를 한 줄로, 높이 가운데 맞춤
                  gap-1(4px): 글자와 하트 사이 간격
                  width/height 12: 글자 크기(text-xs, 12px)와 같은 크기
                  stroke="currentColor": 버튼의 글자 색(네온 테마색)을 그대로 따라감
                  strokeWidth 2.5: 12px로 작게 줄이면 선이 흐려져서 조금 두껍게 */}
              <span className="text-xs inline-flex items-center gap-1">
                Saved
                <svg
                  width="12"
                  height="12"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M19.5 12.6 12 20l-7.5-7.4A5 5 0 1 1 12 6a5 5 0 1 1 7.5 6.6z" />
                </svg>
              </span>
            </button>

            {/* Profile - 마이페이지 */}
            <button
              onClick={() => navigate("/mypage")}
              style={{ color: currentColor }}
              className="flex-1 text-center"
            >
              <span className="text-xs">Profile</span>
            </button>

            {/* 로그인/로그아웃 - 로그인 상태에 따라 글자 전환 */}
            <button
              onClick={handleAuth}
              style={{ color: currentColor }}
              className="flex-1 text-center"
            >
              <span className="text-xs">{currentUser ? "Logout" : "Login"}</span>
            </button>
          </div>
        </div>

        {/* 하단 구분선 */}
        <div
          className="fixed left-1/2 -translate-x-1/2 w-full max-w-lg text-center px-4 z-50"
          style={{
            bottom: "0",
            backgroundColor: "white",
            paddingTop: "0.5rem",
            paddingBottom: "0.5rem",
            borderTop: `1px solid ${currentColor}`,
          }}
        >
          <p className="text-black text-xs">
            @ 2025 Phameme Corp. All rights reserved
          </p>
        </div>
      </div>
    </>
  );
}

export default BottomNav;