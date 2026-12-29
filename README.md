# IT Desk Web

전산 요청 관리 시스템 IT Desk의 웹 화면입니다. 직원은 요청을 작성해 진행 상황을 확인하고, 담당자는 요청을 배정받아 답변·처리합니다.

> 업무용으로 만든 코드를 공개용으로 정리한 사본입니다. 기관명, 서버 주소, DB 테이블 이름 등은 예시 값으로 바꿨고, 내부 운영 문서는 제외했습니다.

## 주요 기능

- 요청 작성, 상세 대화, 공지사항, FAQ
- 관리자 대시보드(현황·추이·담당자별 업무량)와 요청 처리
- AI 요청 분류, 글 다듬기, 답변 초안

## 기술 스택

Next.js 16, React 19, TypeScript, Tailwind CSS 4, shadcn/ui, TanStack Query, BlockNote, Recharts, Docker

## 실행

Node.js 20 이상과 백엔드([`it-desk-was-public`](https://github.com/kim-boyun/it-desk-was-public))가 필요합니다. `.env.local`에 아래 두 값을 넣습니다.

```bash
NEXT_PUBLIC_API_BASE_URL=/api
BACKEND_API_BASE_URL=http://localhost:8000
```

```bash
npm install
npm run dev
```
