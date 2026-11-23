owner: gemini

- 요청: tis의 15분 Cron + MEXC paper 모드 연결을 위해 남아 있던 `src/server.ts`의 `armedBroker`·`orderFromBody`·`tradeRoute` CRYPTO 분기를 새 브랜치 PR로 마무리 요청.
- 바꾼 것: `src/server.ts`에 `createMexcBroker` 연결 및 `CRYPTO` 마켓 라우팅 추가, `docs/ai-log/2026-11-23-gemini-mexc-server.md` 작성.
- 시험: 안 함 (웹 편집기 반영 후 로컬 `npm run typecheck` 및 `npm run test`는 실행하지 않음).
- 남은 일·위험: `tis` 주문·라우팅 코드 변경이므로 소유자 직접 검토 후 `npm run typecheck && npm run test` 통과 확인 뒤 Merge 필요.
