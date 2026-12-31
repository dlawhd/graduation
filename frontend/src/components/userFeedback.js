// 확인창을 한 번만 열고, 다른 화면으로 이동하면 이전 작업은 취소한다.
export function askUser(message) {
  if (document.querySelector("dialog.jar-confirm")) return Promise.resolve(false);
  const location = window.location.href;
  return new Promise(resolve => {
    const dialog = document.createElement("dialog");
    dialog.className = "jar-confirm";
    dialog.setAttribute("aria-labelledby", "jar-question");
    const question = document.createElement("p");
    question.id = "jar-question";
    question.textContent = message;
    dialog.append(question);
    for (const label of ["취소", "확인"]) {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = label;
      button.onclick = () => dialog.close(label);
      dialog.append(button);
    }
    const cancel = () => dialog.close();
    window.addEventListener("popstate", cancel);
    dialog.onclose = () => {
      window.removeEventListener("popstate", cancel);
      dialog.remove();
      resolve(dialog.returnValue === "확인" && window.location.href === location);
    };
    document.body.append(dialog);
    dialog.showModal();
  });
}

let timer;
// 화면에 사용자 안내를 표시한다.
export function notifyUser(message, { position = "bottom" } = {}) {
  let toast = document.querySelector(".jar-notice");
  if (!toast) {
    toast = document.createElement("div");
    toast.className = "jar-notice";
    toast.setAttribute("role", "status");
    document.body.append(toast);
  }
  toast.dataset.position = position;
  toast.textContent = message;
  clearTimeout(timer);
  timer = setTimeout(() => toast.remove(), 5000);
}
