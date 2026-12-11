import { DASHBOARD_STYLES } from "./dashboard-styles.js";
import { DASHBOARD_MARKUP } from "./dashboard-markup.js";
import { DASHBOARD_SCRIPT } from "./dashboard-script.js";

// TIS 대시보드 (보기·분석 전용). 주문·잔고·정지 해제 버튼은 넣지 않는다.
// 읽기 키는 이 브라우저(localStorage tisReadKey)에 두고 Authorization 헤더로 보낸다.
// 예전 탭 저장(sessionStorage)이 있으면 한 번 localStorage로 옮긴다. 401이면 지우고 다시 묻는다.
// 분석 실행도 그 읽기 키만 쓴다. 거래 키는 이 페이지에 두지 않는다. 서버·주소창에 남기지 않는다.
// 주의: 아래 HTML은 TS 템플릿 문자열이라 스크립트에서 백틱과 ${} 를 쓰지 않는다.
export const DASHBOARD_HTML = `<!doctype html>
<html lang="ko"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="robots" content="noindex,nofollow">
<meta name="theme-color" content="#090b10">
<meta name="color-scheme" content="light dark">
<title>TIS 대시보드</title>
<script>
(function(){
  try{
    var t=localStorage.getItem("tisTheme");
    if(t!=="light"&&t!=="dark") t="dark";
    document.documentElement.setAttribute("data-theme", t);
  }catch(e){}
})();
</script>
${DASHBOARD_STYLES}</head>${DASHBOARD_MARKUP}${DASHBOARD_SCRIPT}</body></html>`;

export function dashboardResponse(): Response {
  return new Response(DASHBOARD_HTML, {
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store",
      "x-robots-tag": "noindex, nofollow",
      "x-content-type-options": "nosniff",
      "referrer-policy": "no-referrer",
      "content-security-policy":
        "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; img-src 'self' data:; form-action 'none'; frame-ancestors 'none'; base-uri 'none'",
    },
  });
}
