// 저장·조회는 이 파일 한 곳에서만 한다. 화면은 저장 방식을 모른다.
// Supabase(Việc gần Bạn과 같은 DB·같은 회원)의 ks_ 표. 일자리는 기존 korea_jobs_public을 읽는다.
import { supabase } from './supabase';
import type { Comment, Company, Job, Post, Profile, Review } from './types';
import { VISAS, type VisaCode } from './visa';

const listeners = new Set<() => void>();
export function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}
const changed = () => listeners.forEach((l) => l());
supabase.auth.onAuthStateChange(() => changed());

// 가입 전 고른 비자는 이 브라우저에만(편의용). 가입 뒤에는 프로필의 비자.
const TEMP_VISA = 'ks_temp_visa';
const readTempVisa = (): VisaCode => {
  try { const v = localStorage.getItem(TEMP_VISA); return VISAS.some((x) => x.code === v) ? (v as VisaCode) : 'NONE'; } catch { return 'NONE'; }
};

function fail(error: { message: string } | null) {
  if (error) throw new Error(error.message);
}

type Author = { nickname: string; visa: VisaCode; region: string } | null;
const toPost = (r: Record<string, unknown>): Post => {
  const a = r.author as Author;
  const cc = r.ks_comments as { count: number }[] | undefined;
  return {
    id: String(r.id), authorId: String(r.author_id), authorNickname: a?.nickname ?? '?', authorVisa: a?.visa ?? 'NONE',
    authorRegion: a?.region ?? '', topic: r.topic as Post['topic'], title: String(r.title), body: String(r.body),
    lang: String(r.lang), hostCountry: String(r.host_country), createdAt: String(r.created_at), commentCount: cc?.[0]?.count ?? 0,
  };
};
const POST_COLS = 'id, author_id, topic, title, body, lang, host_country, created_at, author:ks_profiles(nickname, visa, region), ks_comments(count)';

const toReview = (r: Record<string, unknown>): Review => ({
  id: String(r.id), companyId: String(r.company_id), authorVisa: r.author_visa as VisaCode,
  monthlyPayManwon: (r.monthly_pay_manwon as number | null) ?? null, overtime: (r.overtime as Review['overtime']) ?? null,
  dorm: (r.dorm as boolean | null) ?? null, vietnameseCount: (r.vietnamese_count as number | null) ?? null,
  body: (r.body as string | null) ?? '', createdAt: String(r.created_at),
});

export const store = {
  // ── 로그인(Việc gần Bạn 계정 그대로) ──
  async getUserId() {
    const { data } = await supabase.auth.getSession();
    return data.session?.user.id ?? null;
  },
  async login(email: string, password: string) {
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    fail(error);
  },
  async signup(email: string, password: string) {
    // Việc gần Bạn 가입과 같은 형식(구직자). 이메일 확인이 켜져 있으면 확인 뒤 로그인.
    const { data, error } = await supabase.auth.signUp({ email, password, options: { data: { role: 'seeker' } } });
    fail(error);
    return { needConfirm: !data.session };
  },
  async logout() { await supabase.auth.signOut(); },

  // ── 프로필 ──
  async getProfile(): Promise<Profile | null> {
    if (!(await store.getUserId())) return null;
    const { data, error } = await supabase.rpc('ks_my_profile');
    fail(error);
    const r = (data as Record<string, unknown>[] | null)?.[0];
    return r ? { id: String(r.user_id), nickname: String(r.nickname), gender: r.gender as Profile['gender'],
      nationality: String(r.nationality), visa: r.visa as VisaCode, region: String(r.region) } : null;
  },
  async saveProfile(p: Omit<Profile, 'id'>) {
    const uid = await store.getUserId();
    if (!uid) throw new Error('need-login');
    const mine = await store.getProfile();
    const { error } = mine
      ? await supabase.from('ks_profiles').update({ visa: p.visa, region: p.region, updated_at: new Date().toISOString() }).eq('user_id', uid)
      : await supabase.from('ks_profiles').insert({ user_id: uid, ...p });
    if (error?.message.includes('ks_profiles_nickname_uq')) throw new Error('nickname-taken');
    fail(error);
    changed();
  },

  // 비자는 가입 정보가 있으면 그것, 없으면 가입 전 임시값 — 읽기·쓰기 모두 여기 한 곳.
  async getVisa(): Promise<VisaCode> {
    return (await store.getProfile())?.visa ?? readTempVisa();
  },
  async setVisa(v: VisaCode) {
    const me = await store.getProfile();
    if (me) { await store.saveProfile({ ...me, visa: v }); return; }
    try { localStorage.setItem(TEMP_VISA, v); } catch { /* 저장 불가 환경 */ }
    changed();
  },

  // ── 커뮤니티 ──
  async listPosts(topic?: string, limit = 50): Promise<Post[]> {
    let q = supabase.from('ks_posts').select(POST_COLS).order('created_at', { ascending: false }).limit(limit);
    if (topic) q = q.eq('topic', topic);
    const { data, error } = await q;
    fail(error);
    return (data ?? []).map((r) => toPost(r as Record<string, unknown>));
  },
  async getPost(id: string): Promise<Post | null> {
    const { data, error } = await supabase.from('ks_posts').select(POST_COLS).eq('id', id).maybeSingle();
    fail(error);
    return data ? toPost(data as Record<string, unknown>) : null;
  },
  async addPost(input: Pick<Post, 'topic' | 'title' | 'body'>) {
    const uid = await store.getUserId();
    if (!uid) throw new Error('need-login');
    const { data, error } = await supabase.from('ks_posts').insert({ author_id: uid, ...input }).select('id').single();
    fail(error);
    changed();
    return String(data!.id);
  },
  async listComments(postId: string): Promise<Comment[]> {
    const { data, error } = await supabase.from('ks_comments')
      .select('id, post_id, body, created_at, author:ks_profiles(nickname, visa)')
      .eq('post_id', postId).order('created_at');
    fail(error);
    return (data ?? []).map((r) => {
      const a = (r as Record<string, unknown>).author as Author;
      return { id: String(r.id), postId: String(r.post_id), authorNickname: a?.nickname ?? '?', authorVisa: a?.visa ?? 'NONE',
        body: String(r.body), createdAt: String(r.created_at) };
    });
  },
  async addComment(postId: string, body: string) {
    const uid = await store.getUserId();
    if (!uid) throw new Error('need-login');
    const { error } = await supabase.from('ks_comments').insert({ post_id: Number(postId), author_id: uid, body });
    fail(error);
    changed();
  },

  // ── 회사 후기 ──
  async listCompanies(q = '', limit = 50): Promise<Company[]> {
    const { data, error } = await supabase.from('ks_companies')
      .select('id, name, region, industry, host_country, ks_reviews(*)').limit(500);
    fail(error);
    const s = q.trim().toLowerCase();
    return (data ?? [])
      .map((c) => ({ id: String(c.id), name: c.name, region: c.region, industry: c.industry ?? '', hostCountry: c.host_country,
        reviews: ((c.ks_reviews ?? []) as Record<string, unknown>[]).map(toReview) }))
      .filter((c) => !s || c.name.toLowerCase().includes(s) || c.region.toLowerCase().includes(s))
      .sort((a, b) => b.reviews.length - a.reviews.length)
      .slice(0, limit);
  },
  async getCompany(id: string): Promise<Company | null> {
    const { data, error } = await supabase.from('ks_companies')
      .select('id, name, region, industry, host_country, ks_reviews(*)').eq('id', id).maybeSingle();
    fail(error);
    if (!data) return null;
    const reviews = ((data.ks_reviews ?? []) as Record<string, unknown>[]).map(toReview)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return { id: String(data.id), name: data.name, region: data.region, industry: data.industry ?? '', hostCountry: data.host_country, reviews };
  },
  // 같은 이름+지역 회사는 DB 함수가 하나로 모은다. 후기 비자는 DB가 프로필에서 채운다.
  async addReview(company: { name: string; region: string; industry: string },
    review: Pick<Review, 'monthlyPayManwon' | 'overtime' | 'dorm' | 'vietnameseCount' | 'body'>) {
    const { data, error } = await supabase.rpc('ks_add_review', {
      p_company: company.name, p_region: company.region, p_industry: company.industry,
      p_pay: review.monthlyPayManwon, p_overtime: review.overtime, p_dorm: review.dorm,
      p_viet: review.vietnameseCount, p_body: review.body,
    });
    fail(error);
    changed();
    return String(data); // 후기를 쓴 회사 번호
  },

  // ── 일자리: Việc gần Bạn 한국 일자리 표(korea_jobs_public)를 그대로 읽는다 ──
  async listJobs(limit = 50): Promise<Job[]> {
    const { data, error } = await supabase.from('korea_jobs_public')
      .select('id, title, title_vi, company, region, province, salary, visa_status_required, korean_level_required, created_at')
      .order('created_at', { ascending: false }).limit(limit);
    fail(error);
    return (data ?? []).map((j) => ({
      id: String(j.id), title: j.title_vi ?? j.title ?? '', companyName: j.company ?? '', region: j.province ?? j.region ?? '',
      pay: j.salary ?? '', visaText: j.visa_status_required ?? '', koreanLevel: j.korean_level_required ?? '', createdAt: j.created_at,
    }));
  },
};

// 일자리 공고의 비자 글자에 내 비자가 들어 있는지(비자가 안 적힌 공고는 보여 준다)
export function jobFitsVisa(job: Job, visa: VisaCode) {
  return visa === 'NONE' || !job.visaText || job.visaText.toUpperCase().includes(visa);
}
