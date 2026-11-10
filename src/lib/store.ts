// 저장·조회는 이 파일 한 곳에서만 한다. 화면은 저장 방식을 모른다.
// 지금: 이 기기(브라우저) 안에만 저장하는 시험용. 2·3단계에서 Supabase(ks_ 표)로 이 파일 안만 바꾼다.
import type { Comment, Company, Job, Post, Profile, Review } from './types';
import type { VisaCode } from './visa';

type DB = {
  profile: Profile | null;
  tempVisa: VisaCode; // 가입 전 고른 비자
  posts: Post[];
  comments: Comment[];
  companies: Company[];
  reviews: Review[];
  jobs: Job[];
};

const KEY = 'ks_db_v1';
const empty: DB = { profile: null, tempVisa: 'NONE', posts: [], comments: [], companies: [], reviews: [], jobs: [] };

function load(): DB {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? { ...empty, ...JSON.parse(raw) } : { ...empty };
  } catch {
    return { ...empty };
  }
}

function save(db: DB) {
  try { localStorage.setItem(KEY, JSON.stringify(db)); } catch { /* 저장 불가 환경 */ }
  listeners.forEach((l) => l());
}

const listeners = new Set<() => void>();
export function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}

const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
const now = () => new Date().toISOString();

export const store = {
  // 비자는 가입 정보가 있으면 그것, 없으면 가입 전 임시값 — 읽기·쓰기 모두 여기 한 곳.
  getVisa: (): VisaCode => { const db = load(); return db.profile?.visa ?? db.tempVisa; },
  setVisa(v: VisaCode) { const db = load(); if (db.profile) db.profile.visa = v; else db.tempVisa = v; save(db); },

  getProfile: () => load().profile,
  saveProfile(p: Omit<Profile, 'id'>) {
    const db = load();
    db.profile = { id: db.profile?.id ?? uid(), ...p };
    save(db);
    return db.profile;
  },

  listPosts: (topic?: string) =>
    load().posts.filter((p) => !topic || p.topic === topic).sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
  getPost: (id: string) => load().posts.find((p) => p.id === id) ?? null,
  addPost(input: Pick<Post, 'topic' | 'title' | 'body'>) {
    const db = load();
    const me = db.profile;
    if (!me) throw new Error('need-profile');
    const post: Post = {
      id: uid(), authorId: me.id, authorNickname: me.nickname, authorVisa: me.visa, authorRegion: me.region,
      lang: 'vi', hostCountry: 'KR', createdAt: now(), ...input,
    };
    db.posts.push(post);
    save(db);
    return post;
  },
  listComments: (postId: string) =>
    load().comments.filter((c) => c.postId === postId).sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
  commentCount: (postId: string) => load().comments.filter((c) => c.postId === postId).length,
  addComment(postId: string, body: string) {
    const db = load();
    const me = db.profile;
    if (!me) throw new Error('need-profile');
    db.comments.push({ id: uid(), postId, authorNickname: me.nickname, authorVisa: me.visa, body, createdAt: now() });
    save(db);
  },

  listCompanies(q = '') {
    const db = load();
    const s = q.trim().toLowerCase();
    return db.companies
      .filter((c) => !s || c.name.toLowerCase().includes(s) || c.region.toLowerCase().includes(s))
      .map((c) => ({ ...c, reviewCount: db.reviews.filter((r) => r.companyId === c.id).length }))
      .sort((a, b) => b.reviewCount - a.reviewCount);
  },
  getCompany: (id: string) => load().companies.find((c) => c.id === id) ?? null,
  listReviews: (companyId: string) =>
    load().reviews.filter((r) => r.companyId === companyId).sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
  // 같은 이름+지역 회사는 하나로 모은다(회사별로 이야기가 쌓이게).
  addReview(company: Pick<Company, 'name' | 'region' | 'industry'>, review: Omit<Review, 'id' | 'companyId' | 'authorVisa' | 'createdAt'>) {
    const db = load();
    const me = db.profile;
    if (!me) throw new Error('need-profile');
    const key = (s: string) => s.trim().toLowerCase();
    let c = db.companies.find((x) => key(x.name) === key(company.name) && key(x.region) === key(company.region));
    if (!c) { c = { id: uid(), hostCountry: 'KR', ...company }; db.companies.push(c); }
    db.reviews.push({ id: uid(), companyId: c.id, authorVisa: me.visa, createdAt: now(), ...review });
    save(db);
    return c;
  },

  listJobs: () => load().jobs.sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
};
