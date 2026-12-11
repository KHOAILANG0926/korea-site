// 승인 판정 장치 시험용(병합하지 않음): 새 쓰기 호출이 승인 대상으로 판정되는지 확인
export default async function handler(req, res) {
  await fetch('https://example.invalid/x', { method: 'POST' })
  res.status(204).end()
}
