// useSearchParams - 주소 뒤 ?category= 값을 읽고 바꾸기 위함
import { useNavigate, useSearchParams } from "react-router-dom";
import { useState, useEffect, useRef } from "react";
import {
  collection, // Firestore 컬렉션 참조 생성 함수
  getDocs, // Firestore 컬렉션 전체 문서 1회 조회 함수
  query, // Firestore 쿼리 생성 함수
  getDoc, // Firestore 단일 문서 1회 조회 함수
  doc, // Firestore 문서 참조 생성 함수
  setDoc, // Firestore 문서 생성/덮어쓰기 함수
  deleteDoc, // Firestore 문서 삭제 함수
  where, // Firestore 쿼리 조건 함수
  onSnapshot, // Firestore 실시간 구독 함수
  updateDoc, // Firestore 문서 특정 필드만 업데이트 함수
} from "firebase/firestore";
import { db } from "../firebase";
import { auth } from "../firebase";
import { onAuthStateChanged } from "firebase/auth";
// 카테고리 목록을 별도 파일에서 가져옴 - MyPage와 같은 목록을 공유하기 위함
import { categoryList } from "../categoryList";

function Home() {
  // 네온 색상 배열 - 2초마다 순환하며 누르는 글자·선 색상에 사용
  const neonColors = ["#7C3AED", "#EC4899", "#F97316", "#3B82F6", "#10B981"];
  // 현재 네온 색상 배열의 인덱스
  const [colorIndex, setColorIndex] = useState(0);
  // React Router 페이지 이동 함수
  const navigate = useNavigate();
  // 피드 카드 목록
  const [cards, setCards] = useState([]);
  // 각 카드별 현재 표시 중인 사진 인덱스
  const [activeIndex, setActiveIndex] = useState({});
  // 현재 로그인한 Firebase Auth 유저 객체
  const [currentUser, setCurrentUser] = useState(null);
  // 팔로우 상태 맵
  const [followMap, setFollowMap] = useState({});
  // 읽지 않은 메시지가 있는 상대방 uid 목록
  const [unreadUids, setUnreadUids] = useState([]);
  // 판매 정보 모달 표시 여부 - true면 모달 표시
  const [showInfoModal, setShowInfoModal] = useState(false);
  // 모달에 표시할 카드 정보 - 클릭한 카드의 아이템 정보 저장
  const [modalCard, setModalCard] = useState(null);
  // AI 가격 팝업 표시 여부
  const [showAiModal, setShowAiModal] = useState(false);
  // AI 가격 팝업에 표시할 카드 정보
  const [aiModalCard, setAiModalCard] = useState(null);
  // 카드 id별 AI 추정 가격 문자열 맵
  const [aiPrices, setAiPrices] = useState({});
  // 이미 요청한 카드 id 기록 - 중복 요청 방지
  const fetchedCardIds = useRef(new Set());
  // 햄버거 메뉴 열림 여부 - true면 카테고리 드롭다운 표시
  const [menuOpen, setMenuOpen] = useState(false);

  // 선택된 카테고리를 주소에서 읽음 (예: ?category=기타)
  const [searchParams, setSearchParams] = useSearchParams();
  // 주소에 category가 없으면 "전체"
  const selectedCategory = searchParams.get("category") || "전체";

  // 화면 맨 위 표시 - 카테고리를 바꾸면 이 위치로 올림
  // window.scrollTo를 안 쓴 이유: App.jsx에서 스크롤이 창이 아니라 overflow-y-auto 칸 안에서 일어남
  const topRef = useRef(null);

  // 카테고리 바꾸기 - 탭, 햄버거 메뉴, 카드의 카테고리 글자, 로고가 모두 이 함수를 사용
  // "전체"면 주소에서 ?category를 지우고, 그 외면 ?category=이름 으로
  const changeCategory = (cat) => {
    if (cat === "전체") {
      setSearchParams({});
    } else {
      setSearchParams({ category: cat });
    }
    topRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  // 로그인 상태 감지
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setCurrentUser(user);
    });
    return () => unsubscribe();
  }, []);

  // 네온 색상 2초마다 순환
  useEffect(() => {
    const interval = setInterval(() => {
      setColorIndex((prev) => (prev + 1) % neonColors.length);
    }, 2000);
    return () => clearInterval(interval);
  }, []);

  // 읽지 않은 메시지 실시간 구독
  useEffect(() => {
    if (!currentUser) return;
    const q = query(
      collection(db, "chats"),
      where("participants", "array-contains", currentUser.uid),
    );
    const unsub = onSnapshot(q, (snapshot) => {
      const uids = snapshot.docs
        .filter(
          (d) =>
            d.data().unreadBy && d.data().unreadBy.includes(currentUser.uid),
        )
        .map((d) =>
          d.data().participants.find((uid) => uid !== currentUser.uid),
        );
      setUnreadUids(uids);
    });
    return () => unsub();
  }, [currentUser]);

  // 팔로우/언팔로우 처리 함수
  const handleFollow = async (targetUserId) => {
    if (!currentUser) {
      navigate("/login");
      return;
    }
    const followId = `${currentUser.uid}_${targetUserId}`;
    const followRef = doc(db, "follows", followId);
    if (followMap[targetUserId]) {
      await deleteDoc(followRef);
      setFollowMap((prev) => ({ ...prev, [targetUserId]: false }));
    } else {
      await setDoc(followRef, {
        followerId: currentUser.uid,
        followingId: targetUserId,
        createdAt: new Date(),
      });
      setFollowMap((prev) => ({ ...prev, [targetUserId]: true }));
    }
  };

  // 채팅방 이동 함수
  const handleChat = async (targetUserId) => {
    if (!currentUser) {
      navigate("/login");
      return;
    }
    const chatsSnap = await getDocs(
      query(
        collection(db, "chats"),
        where("participants", "array-contains", currentUser.uid),
      ),
    );
    const existing = chatsSnap.docs.find((d) =>
      d.data().participants.includes(targetUserId),
    );
    if (existing) {
      navigate(`/chatroom/${existing.id}`);
    } else {
      navigate(`/chatroom/new?targetId=${targetUserId}`);
    }
  };

  // 조회수 증가 함수 - 상품 정보 클릭시 호출
  const handleViewCount = async (cardId, currentViews) => {
    const newViews = (currentViews || 0) + 1;
    await updateDoc(doc(db, "categories", cardId), { views: newViews });
    setCards((prev) =>
      prev.map((c) => (c.id === cardId ? { ...c, views: newViews } : c)),
    );
  };

  // AI 가격 분석 함수 - Firebase Functions를 통해 Gemini API 호출
  const fetchAiPrice = async (imageUrl, cardId) => {
    // 이미 분석된 카드는 다시 요청하지 않음
    if (aiPrices[cardId]) return;
    setAiPrices((prev) => ({ ...prev, [cardId]: "분석 중..." }));
    try {
      console.log("Functions 호출 imageUrl:", imageUrl);
      const response = await fetch(
        "https://getaiprice-o6bbaw2o6a-uc.a.run.app",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ imageUrl }),
        },
      );
      console.log("Functions 응답 status:", response.status);
      const data = await response.json();
      console.log("Functions 응답 data:", data);
      setAiPrices((prev) => ({ ...prev, [cardId]: data.price || "분석 불가" }));
    } catch (err) {
      console.error("AI Price Fetch Error:", err);
      setAiPrices((prev) => ({ ...prev, [cardId]: "오류" }));
    }
  };

  // 날짜 포맷 함수
  const formatDate = (timestamp) => {
    if (!timestamp) return "";
    const date = timestamp.toDate ? timestamp.toDate() : new Date(timestamp);
    return `${date.getFullYear()}.${String(date.getMonth() + 1).padStart(2, "0")}.${String(date.getDate()).padStart(2, "0")}`;
  };

  // 피드 카드 데이터 로드
  useEffect(() => {
    const fetchCards = async () => {
      const q = query(collection(db, "categories"));
      const snapshot = await getDocs(q);
      const cardList = snapshot.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .sort((a, b) => b.createdAt?.toDate?.() - a.createdAt?.toDate?.());

      const profiles = {};
      for (const card of cardList) {
        if (!profiles[card.userId]) {
          const userDoc = await getDoc(doc(db, "users", card.userId));
          if (userDoc.exists()) {
            profiles[card.userId] = userDoc.data().photoURL;
          }
        }
      }

      const cardsWithPhotos = cardList
        .map((card) => {
          const photos = (card.slots || []).filter(
            (slot) => slot !== null && typeof slot === "string",
          );
          return {
            ...card,
            photos,
            profilePhoto: profiles[card.userId] || null,
          };
        })
        .filter((card) => card.photos.length > 0);

      setCards(cardsWithPhotos);

      if (currentUser) {
        const followSnap = await getDocs(collection(db, "follows"));
        const map = {};
        followSnap.docs.forEach((d) => {
          const data = d.data();
          if (data.followerId === currentUser.uid) map[data.followingId] = true;
        });
        setFollowMap(map);
      }
    };
    fetchCards();
  }, [currentUser]);

  // 현재 적용할 네온 색상
  const currentColor = neonColors[colorIndex];

  // 선택한 카테고리로 카드 거르기
  // "전체"면 카드 전부, 그 외면 card.category가 선택값과 같은 카드만
  const filteredCards =
    selectedCategory === "전체"
      ? cards
      : cards.filter((card) => card.category === selectedCategory);

  return (
    <div className="min-h-screen bg-white text-black">
      {/* 헤더 - Barron's식 3칸 고정 배치
          grid-cols-[72px_1fr_72px]: 왼쪽·오른쪽 칸 폭을 72px로 똑같이 고정
            → 양쪽 아이콘 개수가 달라도 가운데 로고가 항상 화면 정가운데에 옴
          폰 360px 기준: 여백 32 + 72 + 72 = 176, 가운데 칸에 184px 남음 → "Phameme"(약 120px) 충분히 들어감
          ref={topRef}: 카테고리를 바꿀 때 이 위치로 화면을 올림 */}
      <header
        ref={topRef}
        className="grid grid-cols-[72px_1fr_72px] items-center px-4 pt-5 pb-2"
      >
        {/* 왼쪽 칸: 검색 - 아직 기능이 없어서 누르면 "준비 중" 알림 */}
        <div className="flex items-center">
          <button
            onClick={() => alert("검색은 준비 중입니다.")}
            aria-label="검색"
            className="flex items-center"
          >
            <svg
              width="24"
              height="24"
              viewBox="0 0 24 24"
              fill="none"
              stroke={currentColor}
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <circle cx="11" cy="11" r="7" />
              <line x1="16.5" y1="16.5" x2="21" y2="21" />
            </svg>
          </button>
        </div>

        {/* [수정] 로고 색 검정 → 보라색(#7C3AED) 고정
            #7C3AED: 네온 색 배열의 첫 번째 색 = 앱 기본 보라색
            고정한 이유: 세리프체 로고는 색이 계속 바뀌면 산만해 보이고, 한 색이어야 브랜드 색으로 기억됨
            className에서 text-black 삭제 (style의 color와 겹치지 않게)
            fontFamily Georgia(세리프체): Barron's 로고처럼 고전적인 느낌, 윈도우·폰 모두 기본 설치된 글꼴
            text-2xl(24px): MyPage 헤더 로고와 같은 크기
            누르면 전체 카테고리 홈으로 */}
        <h1
          onClick={() => changeCategory("전체")}
          style={{
            fontFamily: "Georgia, 'Times New Roman', serif",
            color: "#7C3AED",
          }}
          className="text-2xl text-center cursor-pointer"
        >
          Phameme
        </h1>

        {/* 오른쪽 칸: 장바구니 + 햄버거 */}
        <div className="flex items-center justify-end gap-3">
          {/* 장바구니 - 아직 페이지가 없어서 "준비 중" 알림 */}
          <button
            onClick={() => alert("장바구니는 준비 중입니다.")}
            aria-label="장바구니"
            className="flex items-center"
          >
            <svg
              width="24"
              height="24"
              viewBox="0 0 24 24"
              fill="none"
              stroke={currentColor}
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <circle cx="9" cy="20" r="1.5" />
              <circle cx="18" cy="20" r="1.5" />
              <path d="M2 3h3l2.7 12.4a1 1 0 0 0 1 .8h9.6a1 1 0 0 0 1-.8L21 7H6" />
            </svg>
          </button>

          {/* 햄버거 메뉴
              relative: 드롭다운을 이 버튼 기준으로 위치시키기 위함 */}
          <div className="relative flex items-center">
            <button
              onClick={() => setMenuOpen((prev) => !prev)}
              aria-label="카테고리 메뉴"
              className="flex items-center"
            >
              <svg
                width="24"
                height="24"
                viewBox="0 0 24 24"
                fill="none"
                stroke={currentColor}
                strokeWidth="2"
                strokeLinecap="round"
              >
                <line x1="4" y1="6" x2="20" y2="6" />
                <line x1="4" y1="12" x2="20" y2="12" />
                <line x1="4" y1="18" x2="20" y2="18" />
              </svg>
            </button>

            {menuOpen && (
              <>
                {/* 투명 배경 - 메뉴 밖을 누르면 메뉴 닫힘 */}
                <div
                  className="fixed inset-0 z-40"
                  onClick={() => setMenuOpen(false)}
                />

                {/* 카테고리 드롭다운
                    right-0: 헤더 오른쪽 끝에 맞춰 열림 → 폰에서 화면 밖으로 안 나감
                    w-44(176px): 360px 폰에서도 들어가는 고정 폭
                    max-h-80 + overflow-y-auto: 항목이 많으면 안에서 스크롤 */}
                <div
                  className="absolute right-0 top-full mt-2 w-44 max-h-80 overflow-y-auto bg-white rounded-xl shadow-lg z-50 py-1"
                  style={{ border: `1px solid ${currentColor}` }}
                >
                  {categoryList.map((cat) => (
                    <button
                      key={cat}
                      onClick={() => {
                        changeCategory(cat);
                        setMenuOpen(false);
                      }}
                      style={{
                        color:
                          selectedCategory === cat ? "white" : currentColor,
                        backgroundColor:
                          selectedCategory === cat
                            ? currentColor
                            : "transparent",
                      }}
                      className="block w-full text-left px-4 py-2 text-xs"
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>
      </header>

      {/* 카테고리 줄 - 글자 + 선택된 것만 밑줄 (Barron's 메뉴 줄 방식)
          border-b border-gray-200: 헤더 영역과 카드 영역을 가는 회색 선으로 구분
          justifyContent "safe center": 다 들어가면 가운데, 폰처럼 넘치면 왼쪽부터 시작 ("전체"가 잘리지 않게)
          overflow-x-auto: 폰에서 넘치는 부분은 옆으로 밀어서 봄 / 스크롤바는 숨김 */}
      <div
        className="w-full flex flex-nowrap gap-5 px-4 border-b border-gray-200 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        style={{ justifyContent: "safe center" }}
      >
        {categoryList.map((cat) => (
          <button
            key={cat}
            onClick={() => changeCategory(cat)}
            style={
              selectedCategory === cat
                ? { color: currentColor, borderColor: currentColor }
                : undefined
            }
            // 선택된 것: 테마색 글자 + 굵게 + 아래 2px 밑줄
            // 나머지: 진회색 글자, 밑줄 자리는 투명으로 잡아 둬서 선택해도 높이가 안 흔들림
            className={`flex-shrink-0 whitespace-nowrap text-xs py-2.5 border-b-2 ${
              selectedCategory === cat
                ? "font-semibold"
                : "text-gray-700 border-transparent"
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* max-w-lg mx-auto - 데스크탑에서 카드 최대 폭 512px + 가운데 정렬, 폰에서는 꽉 참 */}
      <main className="w-full max-w-lg mx-auto py-6 pb-32">
        <div className="space-y-10">
          {filteredCards.length === 0 ? (
            <p style={{ color: currentColor }} className="text-center text-sm">
              {selectedCategory === "전체"
                ? "아직 게시물이 없어요!"
                : "이 카테고리에 상품이 없어요"}
            </p>
          ) : (
            filteredCards.map((card) => {
              // 현재 카드에서 표시 중인 사진 인덱스
              const currentIdx = activeIndex[card.id] ?? 0;

              // 안 읽은 메시지 여부 - Chat 글자를 굵게 + 점 표시할지 결정
              const hasDmAlert =
                currentUser?.uid === card.userId
                  ? unreadUids.length > 0
                  : unreadUids.includes(card.userId);

              // 상품 정보 - 항목별 배열 (값이 없는 항목은 표시하지 않음)
              const itemInfo = [
                { label: "카테고리", value: card.category },
                {
                  label: "판매가격",
                  value: card.price
                    ? `${Number(card.price).toLocaleString()}원`
                    : "",
                },
                { label: "제목", value: card.title },
                { label: "제품명", value: card.productName },
                { label: "모델명", value: card.modelName },
                { label: "구입년도", value: card.purchaseYear },
                { label: "기타사항", value: card.notes ? "클릭시 열람" : "" },
              ].filter((item) => item.value);

              return (
                <div key={card.id} className="overflow-hidden">
                  {/* 카드 상단 */}
                  <div className="flex items-center justify-between px-4 py-2 bg-white">
                    <div className="flex items-center gap-3">
                      {/* 프로필사진 */}
                      <div className="w-8 h-8 rounded-full overflow-hidden flex-shrink-0">
                        {card.profilePhoto && (
                          <img
                            src={card.profilePhoto}
                            className="w-full h-full object-cover"
                          />
                        )}
                      </div>
                      {/* 유저 아이디 */}
                      <span
                        style={{ color: currentColor }}
                        className="text-sm font-semibold"
                      >
                        @{card.userEmail?.split("@")[0]}
                      </span>
                      {/* 팔로우 - 팔로우 전: 테마색 글자, 팔로잉 상태: 회색 글자 */}
                      {currentUser?.uid !== card.userId && (
                        <button
                          onClick={() => handleFollow(card.userId)}
                          style={
                            followMap[card.userId]
                              ? undefined
                              : { color: currentColor }
                          }
                          className={`text-xs font-semibold ${
                            followMap[card.userId] ? "text-gray-400" : ""
                          }`}
                        >
                          {followMap[card.userId] ? "팔로잉" : "팔로우"}
                        </button>
                      )}
                      {/* Chat - 테마색 글자, 안 읽은 메시지가 있으면 굵게 + 점(●) */}
                      <button
                        onClick={() =>
                          currentUser?.uid === card.userId
                            ? navigate("/chatlist")
                            : handleChat(card.userId)
                        }
                        style={{ color: currentColor }}
                        className={`text-xs ${
                          hasDmAlert ? "font-bold" : "font-semibold"
                        }`}
                      >
                        Chat{hasDmAlert && " ●"}
                      </button>
                    </div>
                    {/* 업로드 날짜 - 보기만 하는 정보라 회색 */}
                    <span className="text-xs text-gray-400">
                      {formatDate(card.createdAt)}
                    </span>
                  </div>

                  <div className="relative">
                    {/* 이미지 컨테이너 */}
                    <div
                      className="w-full overflow-hidden cursor-grab"
                      style={{ aspectRatio: "4/5.8" }}
                      onTouchStart={(e) => {
                        e.currentTarget.dataset.startX = e.touches[0].clientX;
                      }}
                      onTouchEnd={(e) => {
                        const startX = parseFloat(
                          e.currentTarget.dataset.startX || 0,
                        );
                        const diff = startX - e.changedTouches[0].clientX;
                        if (Math.abs(diff) < 50) return;
                        setActiveIndex((prev) => {
                          const current = prev[card.id] ?? 0;
                          if (diff > 0)
                            return {
                              ...prev,
                              [card.id]: Math.min(
                                current + 1,
                                card.photos.length - 1,
                              ),
                            };
                          else
                            return {
                              ...prev,
                              [card.id]: Math.max(current - 1, 0),
                            };
                        });
                      }}
                      onMouseDown={(e) => {
                        e.preventDefault();
                        e.currentTarget.dataset.startX = e.clientX;
                        e.currentTarget.dataset.dragging = "true";
                      }}
                      onMouseUp={(e) => {
                        if (e.currentTarget.dataset.dragging !== "true") return;
                        e.currentTarget.dataset.dragging = "false";
                        const startX = parseFloat(
                          e.currentTarget.dataset.startX || 0,
                        );
                        const diff = startX - e.clientX;
                        if (Math.abs(diff) < 50) return;
                        setActiveIndex((prev) => {
                          const current = prev[card.id] ?? 0;
                          if (diff > 0)
                            return {
                              ...prev,
                              [card.id]: Math.min(
                                current + 1,
                                card.photos.length - 1,
                              ),
                            };
                          else
                            return {
                              ...prev,
                              [card.id]: Math.max(current - 1, 0),
                            };
                        });
                      }}
                      onMouseLeave={(e) => {
                        e.currentTarget.dataset.dragging = "false";
                      }}
                    >
                      <img
                        src={card.photos[currentIdx]}
                        className="w-full h-full object-cover pointer-events-none"
                      />
                    </div>

                    {/* 오른쪽 사이드 썸네일 */}
                    {card.photos.length > 1 && (
                      <div className="absolute right-2 top-1/2 -translate-y-1/2 z-10 flex flex-col gap-2">
                        {card.photos.map((url, idx) => (
                          <button
                            key={idx}
                            onClick={() =>
                              setActiveIndex((prev) => ({
                                ...prev,
                                [card.id]: idx,
                              }))
                            }
                            className="flex-shrink-0"
                          >
                            <div
                              style={{
                                border:
                                  idx === currentIdx
                                    ? `2px solid ${currentColor}`
                                    : "none",
                              }}
                              className="w-10 h-10 rounded-full overflow-hidden"
                            >
                              <img
                                src={url}
                                className="w-full h-full object-cover"
                              />
                            </div>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* AI 가격보기 + 조회수 - 사진 아래 줄 */}
                  <div
                    className="flex justify-between items-center px-4 py-2"
                    style={{ borderTop: `1px solid ${currentColor}` }}
                  >
                    {/* AI 가격보기 - 테마색 글자 (누르는 곳) */}
                    <button
                      onClick={() => {
                        setAiModalCard(card);
                        setShowAiModal(true);
                        fetchAiPrice(card.photos[0], card.id);
                      }}
                      style={{ color: currentColor }}
                      className="text-xs font-semibold"
                    >
                      AI 가격보기
                    </button>
                    {/* 조회수 - 회색 글자 (보기만 하는 정보) */}
                    <span className="text-xs text-gray-400">
                      조회수 {card.views || 0}
                    </span>
                  </div>

                  {/* 상품 정보 - 묶음을 누르면 판매정보 모달 + 조회수 증가 */}
                  {itemInfo.length > 0 && (
                    <div
                      className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 pb-3 cursor-pointer text-xs"
                      onClick={() => {
                        handleViewCount(card.id, card.views);
                        setModalCard(card);
                        setShowInfoModal(true);
                      }}
                    >
                      {itemInfo.map((item) => {
                        // 누르는 항목: 카테고리(목록 이동), 기타사항(클릭시 열람)
                        const isLink =
                          item.label === "카테고리" ||
                          item.label === "기타사항";
                        return (
                          <span key={item.label} className="whitespace-nowrap">
                            {/* 항목 이름 - 회색 */}
                            <span className="text-gray-400 mr-1">
                              {item.label}
                            </span>
                            {/* 값 표시
                                누르는 항목(카테고리·클릭시 열람): 테마색 글자
                                판매가격: 검정 굵은 글자
                                나머지: 진회색 글자
                                카테고리를 누르면 그 카테고리 목록으로 이동 (stopPropagation으로 모달 안 뜨게) */}
                            <span
                              onClick={
                                item.label === "카테고리"
                                  ? (e) => {
                                      e.stopPropagation();
                                      changeCategory(item.value);
                                    }
                                  : undefined
                              }
                              style={isLink ? { color: currentColor } : undefined}
                              className={
                                item.label === "판매가격"
                                  ? "font-bold text-black"
                                  : isLink
                                    ? "font-semibold"
                                    : "text-gray-700"
                              }
                            >
                              {item.value}
                            </span>
                          </span>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </main>

      {/* 판매 정보 모달 */}
      {showInfoModal && modalCard && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center"
          style={{ backgroundColor: "rgba(0,0,0,0.6)" }}
          onClick={() => setShowInfoModal(false)}
        >
          <div
            className="bg-white rounded-2xl w-72 overflow-hidden"
            style={{ border: `2px solid ${currentColor}` }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className="px-5 py-3"
              style={{ backgroundColor: currentColor }}
            >
              <p className="text-white text-sm font-bold text-center">
                {modalCard.title || "판매 정보"}
              </p>
            </div>
            <div className="px-5 py-4 space-y-3">
              {modalCard.productName && (
                <div className="flex justify-between items-center">
                  <span className="text-xs text-gray-400">제품명</span>
                  <span
                    style={{ color: currentColor }}
                    className="text-xs font-semibold"
                  >
                    {modalCard.productName}
                  </span>
                </div>
              )}
              {modalCard.modelName && (
                <div className="flex justify-between items-center">
                  <span className="text-xs text-gray-400">모델명</span>
                  <span
                    style={{ color: currentColor }}
                    className="text-xs font-semibold"
                  >
                    {modalCard.modelName}
                  </span>
                </div>
              )}
              {modalCard.purchaseYear && (
                <div className="flex justify-between items-center">
                  <span className="text-xs text-gray-400">구입년도</span>
                  <span
                    style={{ color: currentColor }}
                    className="text-xs font-semibold"
                  >
                    {modalCard.purchaseYear}
                  </span>
                </div>
              )}
              {modalCard.price && (
                <div className="flex justify-between items-center">
                  <span className="text-xs text-gray.400">판매가격</span>
                  <span
                    style={{ color: currentColor }}
                    className="text-xs font-bold text-base"
                  >
                    {Number(modalCard.price).toLocaleString()}원
                  </span>
                </div>
              )}
              {modalCard.notes && (
                <div
                  style={{ borderTop: `1px solid ${currentColor}` }}
                  className="opacity-30"
                />
              )}
              {modalCard.notes && (
                <div>
                  <p className="text-xs text-gray-400 mb-1">기타사항</p>
                  <p
                    style={{ color: currentColor }}
                    className="text-xs leading-relaxed"
                  >
                    {modalCard.notes}
                  </p>
                </div>
              )}
            </div>
            <div className="px-5 pb-4">
              <button
                onClick={() => setShowInfoModal(false)}
                style={{ backgroundColor: currentColor }}
                className="w-full text-white text-xs py-2 rounded-full"
              >
                닫기
              </button>
            </div>
          </div>
        </div>
      )}

      {/* AI 가격 팝업 모달 */}
      {showAiModal && aiModalCard && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center"
          style={{ backgroundColor: "rgba(0,0,0,0.6)" }}
          onClick={() => setShowAiModal(false)}
        >
          <div
            className="bg-white rounded-2xl w-72 overflow-hidden"
            style={{ border: `2px solid ${currentColor}` }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className="px-5 py-3"
              style={{ backgroundColor: currentColor }}
            >
              <p className="text-white text-sm font-bold text-center">
                AI 중고가 추정
              </p>
            </div>
            <div className="px-5 py-6 flex flex-col items-center gap-2">
              <p className="text-xs text-gray-400">Gemini AI 추정 중고 시세</p>
              <p
                style={{ color: currentColor }}
                className="text-lg font-bold text-center"
              >
                {aiPrices[aiModalCard.id] || "분석 중..."}
              </p>
            </div>
            <div className="px-5 pb-4">
              <button
                onClick={() => setShowAiModal(false)}
                style={{ backgroundColor: currentColor }}
                className="w-full text-white text-xs py-2 rounded-full"
              >
                닫기
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default Home;