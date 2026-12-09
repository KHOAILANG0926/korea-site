// 관심·문의가 등록물을 가리키는 글자("listing:<id>"). 만드는 곳과 읽는 곳을 이 파일 하나로 모은다.
export const listingRef = (id: string) => `listing:${id}`
export const isListingRef = (ref: string) => ref.startsWith('listing:')
export const listingIdOf = (ref: string) => ref.slice('listing:'.length)
