import type { Topic } from './types';

export const TOPICS: { code: Topic; label: string }[] = [
  { code: 'cong-viec', label: 'Công việc' },
  { code: 'doi-cong-ty', label: 'Đổi công ty' },
  { code: 'visa', label: 'Visa' },
  { code: 'cuoc-song', label: 'Cuộc sống' },
  { code: 'hoi-dap', label: 'Hỏi đáp' },
];
export const topicLabel = (t: string) => TOPICS.find((x) => x.code === t)?.label ?? t;
