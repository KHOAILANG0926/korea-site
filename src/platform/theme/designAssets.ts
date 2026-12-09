// 기존 미니어처 동네 디자인 이미지를 나중에 끼우는 자리. 이미지는 대표가 제공하는 원본만 쓴다(새로 만들지 않는다).
// 파일을 public/design/ 에 넣고 아래에 경로만 적으면 광장 무대·메인에 적용된다.
export const DESIGN: { plazaBackdrop: string | null; mainBackdrop: string | null } = {
  plazaBackdrop: null, // 광장 내부 디자인은 3단계(이번 범위 아님)
  mainBackdrop: '/design/main-bg.webp', // 대표 제공 확정 원본(2026-12-09). 변경·재생성 금지
}
