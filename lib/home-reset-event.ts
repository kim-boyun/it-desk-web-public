/** 사이드바 로고·작성 등에서 홈 작성 플로우를 처음 화면으로 되돌릴 때 사용 */
export const HOME_RESET_EVENT = "it-desk:home-reset";

export function dispatchHomeReset() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(HOME_RESET_EVENT));
  }
}
