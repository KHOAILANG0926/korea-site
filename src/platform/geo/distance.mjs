/** 두 지점 사이 거리(km, 지구 반지름 6371). 화면과 서버 함수가 같이 쓴다. */
export function distanceKm(a, b) {
  const rad = (d) => (d * Math.PI) / 180; const dLat = rad(b.lat - a.lat); const dLng = rad(b.lng - a.lng)
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)))
}
