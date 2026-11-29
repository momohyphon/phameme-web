import { useNavigate, useLocation } from "react-router-dom";
import { useEffect, useState } from "react";
import { auth, db } from "../firebase";
// signOut - 하단 바에서 로그아웃 처리하기 위해 필요
import { onAuthStateChanged, signOut } from "firebase/auth";
import { collection, query, where, onSnapshot } from "firebase/firestore";

function BottomNav() {
  const navigate = useNavigate();
  const location = useLocation();
  // 네온 색상 배열 - 2초마다 순환
  const neonColors = ["#7C3AED", "#EC4899", "#F97316", "#3B82F6", "#10B981"];
  // 현재 네온 색상 인덱스
  const [colorIndex, setColorIndex] = useState(0);
  // 읽지 않은 메시지 수 - Chat 버튼 위에 표시
  const [unreadCount, setUnreadCount] = useState(0);
  // 현재 로그인한 유저 - null이면 비로그인 (Login / Logout 글자 전환용)
  const [currentUser, setCurrentUser] = useState(null);
  // [수정] gutter - 카드가 들어 있는 스크롤 칸의 스크롤바 폭(px)
  // PC는 약 17px, 폰은 스크롤바가 화면 위에 떠서 0
  const [gutter, setGutter] = useState(0);

  // 네온 색상 2초마다 순환
  useEffect(() => {
    const interval = setInterval(() => {
      setColorIndex((prev) => (prev + 1) % neonColors.length);
    }, 2000);
    return () => clearInterval(interval);
  }, []);

  // [수정] 스크롤바 폭 재기
  // 이유: 카드는 "화면 폭 - 스크롤바" 의 가운데, 하단 바는 "화면 전체" 가운데에 놓여서 PC에서 8px 어긋남
  // box: App.jsx의 스크롤 칸 (overflow-y-auto) - App.jsx는 건드리지 않고 여기서 찾아서 잼
  // offsetWidth - clientWidth: 칸 전체 폭에서 내용 폭을 빼면 스크롤바 폭
  // ResizeObserver: 카드가 다 불러와져 스크롤바가 새로 생기거나 창 크기가 바뀌면 다시 잼
  // location.pathname: 페이지가 바뀌면 내용 길이가 달라지므로 다시 잼
  useEffect(() => {
    const box = document.querySelector(".overflow-y-auto");
    if (!box) return;
    const measure = () => setGutter(box.offsetWidth - box.clientWidth);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(box);
    if (box.firstElementChild) ro.observe(box.firstElementChild);
    return () => ro.disconnect();
  }, [location.pathname]);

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
        {/* 탭 바 - 위에 가는 회색 선 하나만 있는 평평한 바
            bottom 2rem: 아래 저작권 줄 바로 위에 붙임
            max-w-lg: 카드와 같은 최대 폭
            z-50: 사진 위에 표시
            [수정] left-1/2 클래스 → style left: calc(50% - 스크롤바 폭의 절반)
            이유: 카드 가운데와 똑같은 위치에 오게 (PC 8px 어긋남 해결, 폰은 gutter 0이라 그대로) */}
        <div
          className="fixed -translate-x-1/2 w-full max-w-lg z-50 bg-white border-t border-gray-200"
          style={{ bottom: "2rem", left: `calc(50% - ${gutter / 2}px)` }}
        >
          <div className="flex justify-around items-center px-4 py-3">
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
                    className="absolute -top-2 -right-4 text-xs font-bold rounded-full w-4 h-4 flex items-center justify-center"
                  >
                    {unreadCount}
                  </span>
                )}
              </span>
            </button>

            {/* Saved - 하트는 글자 오른쪽
                아직 찜 페이지가 없어서 누르면 "준비 중" 알림 */}
            <button
              onClick={() => alert("Saved는 준비 중입니다.")}
              style={{ color: currentColor }}
              className="flex-1 text-center"
            >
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

        {/* 하단 저작권 줄
            [수정] left-1/2 클래스 → style left: calc(50% - 스크롤바 폭의 절반) (탭 바와 같은 이유) */}
        <div
          className="fixed -translate-x-1/2 w-full max-w-lg text-center px-4 z-50 bg-white border-t border-gray-100"
          style={{
            bottom: "0",
            left: `calc(50% - ${gutter / 2}px)`,
            paddingTop: "0.5rem",
            paddingBottom: "0.5rem",
          }}
        >
          <p className="text-gray-400 text-xs">
            @ 2025 Phameme Corp. All rights reserved
          </p>
        </div>
      </div>
    </>
  );
}

export default BottomNav;