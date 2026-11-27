# 크리에이터 정산 관리 (시연용 데모)

엑셀로 하던 크리에이터 정산을 웹으로 옮긴 모습을 보여 주는 관리자 화면 데모입니다.
관리자가 월별 매출·지출을 입력하면 계약 조건(분배율·공제 항목·사업자 유형)에 따라 지급액이 계산됩니다.

- 데모: https://new-hyeonwoo.github.io/creator-settlement-demo/
- 서버·DB 없이 브라우저 안에서만 동작합니다. 처음에는 내장 샘플로 채우고, 이후 변경은 localStorage 에 저장합니다. 왼쪽 아래 「샘플로 초기화」로 되돌립니다.
- 이름·채널·금액은 모두 지어낸 샘플입니다.

## 화면

| | 화면 | 주소 |
|---|---|---|
| 1 | 대시보드 | `/` |
| 2 | 크리에이터 목록·상세 | `/creators/`, `/creators/detail/?id=` |
| 3 | 계약 등록·수정 (분배율 이력) | `/contracts/`, `/contracts/edit/?id=` |
| 4 | 월별 데이터 입력 (엑셀처럼 칸 이동·붙여넣기) | `/input/?month=` |
| 5 | 정산 계산 결과 (단계 펼침, 확정·확정 취소) | `/settlement/?month=` |
| 6 | 월별 내역 조회 (기간 필터, CSV) | `/history/` |
| 7 | 엑셀 이관 (행별 검증) | `/import/` |

화면별 캡처는 [`docs/screens`](docs/screens) 에 있습니다.

## 예시 정산 규칙

데모용으로 정한 예시 규칙입니다. 실제 계약 규칙이 아닙니다.

- 정산 대상액 = 월 매출 − 계약별 공제 항목 합계 (0 미만이면 0)
- 크리에이터 몫 = 정산 대상액 × 분배율 (원 미만 버림)
- 원천세: 개인(사업소득) 3.3% = 소득세 3% + 지방소득세(소득세의 10%), 각각 10원 미만 버림. 개인사업자·법인은 원천징수 없음(세금계산서 발행 대상)
- 지급액 = 크리에이터 몫 − 원천세
- 분배율은 적용 시작 월부터만 새 기준을 씁니다. 확정한 달은 확정 당시 결과를 보관합니다.

## 계산 규칙을 바꾸려면

1. 세율·버림 단위·원천징수 대상은 `lib/settlement.ts` 의 `RULES` 값을 고칩니다.
2. 계산 순서(매출 → 공제 → 분배 → 원천세 → 지급액)는 같은 파일의 `settle()` 함수를 고칩니다. 화면은 이 함수 결과만 보여 줍니다.
3. 고친 뒤 `tests/settlement.test.ts` 의 기대값을 새 규칙으로 손계산해 바꾸고 `npm test` 로 확인합니다. (화면의 규칙 안내문은 `components/ui.tsx` 의 `RulesPanel`)

## 실행

```bash
npm install
npm run dev        # http://localhost:3000
npm test           # 계산 함수·규칙 단위 테스트
npm run build      # 정적 파일을 out/ 에 만든다
node qa/walk.mjs   # 빌드한 화면을 브라우저로 돌려 보는 점검 (playwright 필요, out/ 을 4173 포트로 띄운 뒤)
```

하위 경로에 올릴 때는 `BASE_PATH=/creator-settlement-demo npm run build` 로 빌드합니다.

## 구조

```
lib/settlement.ts   금액 계산 (원 단위 정수, 순수 함수)
lib/actions.ts      확정·확정 취소·기준 변경 등 상태를 바꾸는 규칙
lib/derive.ts       월별 결과·상태 집계
lib/importRows.ts   엑셀 행 검증
lib/sample.ts       내장 샘플 데이터
lib/store.ts        localStorage 저장
app/                화면 7개
tests/              단위 테스트
```
