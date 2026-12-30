// 브라우저의 루트 요소에 React 앱을 연결한다.
import RecoveryBoundary from "./components/RecoveryBoundary";
import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import { BrowserRouter } from "react-router-dom";
import "./index.css";
import {
  StompClientProvider,
} from "./realtime/StompClientProvider";

if (import.meta.env.PROD) {
  // 페이지에 전달된 개발자 도구 단축키만 처리한다. 브라우저 메뉴는 브라우저가 제어한다.
  window.addEventListener("keydown", (event) => {
    const isInspectShortcut = event.ctrlKey && event.shiftKey &&
      !event.altKey && !event.metaKey &&
      (event.code === "KeyI" || event.code === "KeyC");

    if (event.key === "F12" || isInspectShortcut) {
      event.preventDefault();
    }
  }, { capture: true });
}

const root = ReactDOM.createRoot(
  document.getElementById("root")
);

root.render(
  <React.StrictMode>
    <RecoveryBoundary>
      <BrowserRouter>
        <StompClientProvider>
          <App />
        </StompClientProvider>
      </BrowserRouter>
    </RecoveryBoundary>
  </React.StrictMode>
);