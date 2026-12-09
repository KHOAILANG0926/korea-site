import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { validateImage } from '../data/files'
import { useRepo } from '../data/provider'
import { useKindDef } from '../blocks'
import type { ListingKind } from '../data/types'
import { useI18n } from '../i18n'
import Gate from '../ui/Gate'
import { errorKey } from '../ui/errorText'

export default function ListingForm({ kinds, basePath }: { kinds: ListingKind[]; basePath: string }) {
  const { t, country } = useI18n(); const repo = useRepo(); const nav = useNavigate(); const kindOf = useKindDef()
  const [f, setF] = useState({ kind: kinds[0], title: '', desc: '', price: '', city: '' }); const [attrs, setAttrs] = useState<Record<string, string>>({}); const [file, setFile] = useState<File | null>(null)
  const [msg, setMsg] = useState(''); const [busy, setBusy] = useState(false)
  const pick = (f2: File | null) => { setMsg(''); if (f2) { try { validateImage(f2) } catch (e) { setMsg(t(errorKey(e))); setFile(null); return } } setFile(f2) }
  const submit = async () => {
    if (!f.title.trim() || busy) return
    setBusy(true)
    try {
      const imageUrl = file ? await repo.uploadImage(file) : null
      const fields = kindOf(f.kind)?.fields ?? []; const clean = Object.fromEntries(fields.flatMap((x) => (attrs[x.key]?.trim() ? [[x.key, x.type === 'number' ? Number(attrs[x.key]) : attrs[x.key].trim()]] : [])))
      const l = await repo.createListing({ ...f, country, attrs: clean, imageUrl }); nav(`/${basePath}/${l.id}`)
    } catch (e) { setMsg(t(errorKey(e))) } finally { setBusy(false) }
  }
  return (
    <Gate>
      <section>
        <h2>{t('listing.new')}</h2>
        <form className="card" onSubmit={(e) => { e.preventDefault(); void submit() }}>
          {kinds.length > 1 && <label>{t('post.kind')}<select value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value as ListingKind })} data-testid="post-kind">
            {kinds.map((k) => <option key={k} value={k}>{t(kindOf(k)?.labelKey ?? k)}</option>)}</select></label>}
          <label>{t('common.title')}<input data-testid="post-title" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></label>
          <label>{t('common.desc')}<textarea data-testid="post-desc" value={f.desc} onChange={(e) => setF({ ...f, desc: e.target.value })} /></label>
          <label>{t('common.price')}<input value={f.price} onChange={(e) => setF({ ...f, price: e.target.value })} /></label>
          <label>{t('common.city')}<input value={f.city} onChange={(e) => setF({ ...f, city: e.target.value })} /></label>
          {kindOf(f.kind)?.fields?.map((x) => <label key={x.key}>{t(x.labelKey)}<input type={x.type === 'number' ? 'number' : 'text'} data-testid={`post-attr-${x.key}`} value={attrs[x.key] ?? ''} onChange={(e) => setAttrs({ ...attrs, [x.key]: e.target.value })} /></label>)}
          <label>{t('listing.image')}<input type="file" accept="image/*" data-testid="post-image" onChange={(e) => pick(e.target.files?.[0] ?? null)} /></label>
          {file && <img src={URL.createObjectURL(file)} alt="" data-testid="post-image-preview" style={{ maxWidth: '100%', maxHeight: 160, borderRadius: 8 }} />}
          <button data-testid="post-submit" disabled={busy}>{t('common.register')}</button>
        </form>
        {msg && <p className="muted">{msg}</p>}
      </section>
    </Gate>
  )
}
