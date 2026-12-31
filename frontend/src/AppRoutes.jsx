// 페이지 경로와 지연 로딩, 계정별 화면 초기화 기준을 한곳에서 관리한다.
import { Suspense } from "react";
import { Routes, Route, Link, useParams } from "react-router-dom";
import { lazyPage } from "./components/RecoveryBoundary";
import { getCurrentUserId } from "./utils/currentUserId.mjs";
import Home from "./pages/Home";
import StatusNotice from "./components/feedback/StatusNotice";
import LoginSuccess from "./pages/LoginSuccess";
const OperatorPasskeyPage = lazyPage(() => import("./pages/OperatorPasskeyPage"));
const InvitePage = lazyPage(() => import("./pages/InvitePage"));
const SignupPage = lazyPage(() => import("./pages/SignupPage"));
/*
 * 자체 로그인 아이디 찾기 페이지
 */
const FindLoginIdPage = lazyPage(() => import("./pages/FindLoginIdPage"));
/*
 * LOCAL 계정 비밀번호 찾기 / 재설정 페이지
 */
const FindPasswordPage = lazyPage(() => import("./pages/FindPasswordPage"));
const SocialConnectionsPage = lazyPage(() => import("./pages/SocialConnectionsPage"));
const JarsPage = lazyPage(() => import("./pages/JarsPage"));
const JarsNewPage = lazyPage(() => import("./pages/JarsNewPage"));
const JarDesignNewPage = lazyPage(() => import("./pages/JarDesignNewPage"));
const JarDetailPage = lazyPage(() => import("./pages/JarDetailPage"));
const SupportInquiriesPage = lazyPage(() => import("./pages/SupportInquiriesPage"));
const SupportNewPage = lazyPage(() => import("./pages/SupportNewPage"));
const SupportHelpPage = lazyPage(() => import("./pages/SupportHelpPage"));
const SupportLoginHelpPage = lazyPage(() => import("./pages/SupportLoginHelpPage"));

export default function AppRoutes({
  me, checkingAuth, supportUserId, setMyJarsPreview, setLoginToastMessage,
  handleJarTargetViewed, handleSupportInquiryViewed,
}) {
  return (
  <Routes>
      {/*
       * App에서 이미 확인한 로그인 정보를 Home에 전달한다.
       *
       * Home이 /api/v1/me를 다시 호출하지 않도록 해서
       * 첫 화면의 중복 인증 요청을 제거한다.
       */}
      <Route
        path="/"
        element={
          <Home
            me={me}
            checkingAuth={checkingAuth}
          />
        }
      />

      {/*
       * Memory Jar 자체 회원가입 페이지
       *
       * 로그인하지 않은 사용자도 접근할 수 있는
       * 공개 페이지다.
       */}
      <Route
        path="/signup"
        element={<SignupPage />}
      />

      {/*
       * =========================================================
       * Memory Jar 아이디 찾기
       * =========================================================
       *
       * 로그인하지 않은 사용자가
       * 이메일 본인 인증을 통해
       * 자신의 LOCAL loginId를 확인하는 공개 페이지다.
       */}
      <Route
        path="/find-id"
        element={
          <FindLoginIdPage />
        }
      />
      {/*
       * =========================================================
       * 비밀번호 찾기 / 재설정
       * =========================================================
       *
       * LOCAL 계정의:
       *
       * 아이디 확인
       * → 이메일 인증
       * → 새 비밀번호 변경
       *
       * 을 처리하는 공개 페이지다.
       */}
      <Route
        path="/find-password"
        element={
          <FindPasswordPage />
        }
      />
      <Route path="/account/connections" element={
        <Suspense fallback={<StatusNotice type="loading">연결 화면을 준비하고 있어요.</StatusNotice>}>
          <SocialConnectionsPage key={supportUserId} userId={supportUserId} checkingAuth={checkingAuth} />
        </Suspense>
      } />
      <Route path="/login/success" element={<LoginSuccess />} />
      <Route path="/login/operator-passkey" element={<OperatorPasskeyPage />} />
      <Route path="/jars" element={
        <Suspense fallback={<StatusNotice type="loading" title="내 저금통을 준비하고 있어요." />}>
          <JarsPage key={supportUserId} me={me} checkingAuth={checkingAuth} onRecentJars={setMyJarsPreview} />
        </Suspense>
      } />
      <Route path="/jars/new" element={
        <Suspense fallback={<StatusNotice type="loading" title="만들기 화면을 준비하고 있어요." />}>
          <JarsNewPage key={me?.userId ?? me?.id} userId={me?.userId ?? me?.id} />
        </Suspense>
      } />
      <Route path="/help" element={<Suspense fallback={<p className="p-6">도움말을 준비하고 있어요.</p>}><SupportHelpPage me={me} checkingAuth={checkingAuth}/></Suspense>} />
      <Route path="/support/new" element={<Suspense fallback={<p className="p-6">문의 화면을 준비하고 있어요.</p>}><SupportNewPage key={supportUserId} me={me} checkingAuth={checkingAuth}/></Suspense>} />
      <Route path="/support/login-help" element={<Suspense fallback={<p className="p-6">로그인 도움을 준비하고 있어요.</p>}><SupportLoginHelpPage me={me} checkingAuth={checkingAuth}/></Suspense>} />
      <Route path="/jars/design/new" element={checkingAuth
        ? <StatusNotice type="loading" title="로그인 상태를 확인하고 있어요." />
        : <Suspense fallback={<StatusNotice type="loading" title="디자인 공방을 준비하고 있어요." />}>
            <JarDesignNewPage key={supportUserId} userId={getCurrentUserId(me)} />
          </Suspense>} />
      <Route path="/jars/:jarId" element={<JarDetailRoute me={me} checkingAuth={checkingAuth} onSuccess={setLoginToastMessage} onTargetViewed={handleJarTargetViewed} />} />
      <Route path="/support/inquiries" element={<Suspense fallback={<p className="p-6">문의함을 준비하고 있어요.</p>}><SupportInquiriesPage key={supportUserId} me={me} checkingAuth={checkingAuth} /></Suspense>} />
      <Route path="/support/inquiries/:inquiryId" element={<Suspense fallback={<p className="p-6">문의함을 준비하고 있어요.</p>}><SupportInquiriesPage key={supportUserId} me={me} checkingAuth={checkingAuth} onInquiryViewed={handleSupportInquiryViewed} /></Suspense>} />
      <Route path="/admin/support/inquiries" element={<Suspense fallback={<p className="p-6">운영 문의함을 준비하고 있어요.</p>}><SupportInquiriesPage key={supportUserId} me={me} checkingAuth={checkingAuth} operator onInquiryViewed={handleSupportInquiryViewed} /></Suspense>} />
      <Route path="/admin/support/inquiries/:inquiryId" element={<Suspense fallback={<p className="p-6">운영 문의함을 준비하고 있어요.</p>}><SupportInquiriesPage key={supportUserId} me={me} checkingAuth={checkingAuth} operator onInquiryViewed={handleSupportInquiryViewed} /></Suspense>} />
      {/*
       * 초대 페이지에 App이 이미 확인한 로그인 사용자 정보를 전달한다.
       * InvitePage에서 /api/v1/me를 다시 호출하지 않아 중복 요청을 줄인다.
       */}
      <Route path="/invite/:code" element={<InvitePage me={me} checkingAuth={checkingAuth} />} />
      <Route path="*" element={<section className="mx-auto max-w-lg px-5 py-20 text-center">
        <h1 className="text-2xl font-black text-slate-900">페이지를 찾을 수 없어요</h1>
        <p className="mt-3 text-sm leading-6 text-slate-600">주소를 확인하거나 아래에서 다시 시작해 주세요.</p>
        <Link to={me ? "/jars" : "/"} className="mt-6 inline-flex min-h-11 items-center rounded-xl bg-emerald-800 px-5 font-bold text-white">
          {me ? "내 저금통으로" : "홈으로"}
        </Link>
      </section>} />
    </Routes>
  );
}

/** 저금통이나 계정이 바뀌면 이전 모달·폼·비동기 작업 상태를 새 화면에 넘기지 않는다. */
function JarDetailRoute({ me, checkingAuth, onSuccess, onTargetViewed }) {
  const { jarId } = useParams();
  // 최초 계정 확인 전후로 상세 페이지를 두 번 마운트해 같은 조회를 반복하지 않는다.
  if (checkingAuth) return <StatusNotice type="loading" title="로그인 상태를 확인하고 있어요." />;
  return <Suspense fallback={<StatusNotice type="loading" title="저금통을 준비하고 있어요." />}>
    <JarDetailPage key={`${getCurrentUserId(me)}:${jarId}`} me={me} onSuccess={onSuccess} onTargetViewed={onTargetViewed} />
  </Suspense>;
}
