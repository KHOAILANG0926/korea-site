import { useI18n } from '../i18n'
import { pageNumbers } from './pages'
import { pcText } from './pcText'

/** 쪽 번호 줄 ‹ 1 2 3 › (병원·일자리·방·중고·상점 목록). more: 아직 안 받은 글이 있으면 마지막 쪽에서도 › 로 이어 받는다. */
export default function Pager({ page, pages, go, id, more }: { page: number; pages: number; go: (n: number) => void; id: string; more?: boolean }) {
  const { language } = useI18n(); const x = pcText(language)
  if (pages < 2 && !more) return null
  return <nav className="pages" aria-label={x('pages')} data-testid={`${id}-pages`}>
    <button type="button" disabled={page === 1} aria-label={x('prev')} data-testid={`${id}-prev`} onClick={() => go(page - 1)}>‹</button>
    {pageNumbers(page, pages).map((n, i) => (n ? <button type="button" key={n} aria-current={n === page ? 'page' : undefined} onClick={() => go(n)}>{n}</button> : <span key={`gap${i}`}>…</span>))}
    <button type="button" disabled={page === pages && !more} aria-label={x('next')} data-testid={`${id}-next`} onClick={() => go(page + 1)}>›</button></nav>
}
