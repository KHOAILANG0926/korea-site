import type { VisaCode } from './visa';

// 나라·언어는 고정하지 않고 값으로 둔다(CLAUDE.md 0절). 지금은 host_country='KR', lang='vi'로 시작.
export type Profile = {
  id: string;
  nickname: string;
  gender: 'nam' | 'nu';
  nationality: string; // 'VN' 등
  visa: VisaCode;
  region: string; // 한국 안 시·도
};

export type Topic = 'cong-viec' | 'doi-cong-ty' | 'visa' | 'cuoc-song' | 'hoi-dap';

export type Post = {
  id: string;
  authorId: string;
  authorNickname: string;
  authorVisa: VisaCode;
  authorRegion: string;
  topic: Topic;
  title: string;
  body: string;
  lang: string;
  hostCountry: string;
  createdAt: string;
  commentCount: number;
};

export type Comment = {
  id: string;
  postId: string;
  authorNickname: string;
  authorVisa: VisaCode;
  body: string;
  createdAt: string;
};

export type Company = {
  id: string;
  name: string;
  region: string;
  industry: string;
  hostCountry: string;
  reviews: Review[];
};

export type Review = {
  id: string;
  companyId: string;
  authorVisa: VisaCode;
  monthlyPayManwon: number | null; // 월급(만 원)
  overtime: 'it' | 'vua' | 'nhieu' | null; // 잔업 적음/보통/많음
  dorm: boolean | null;
  vietnameseCount: number | null;
  body: string;
  createdAt: string;
};

// Việc gần Bạn 한국 일자리(korea_jobs_public)에서 읽은 값. 비자는 공고에 적힌 글자 그대로.
export type Job = {
  id: string;
  companyName: string;
  title: string;
  region: string;
  pay: string;
  visaText: string;
  koreanLevel: string;
  createdAt: string;
};
