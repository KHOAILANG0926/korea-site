// Việc gần Bạn과 같은 Supabase·같은 회원. 공개용 키(anon)는 jobi-app src/lib/supabase.ts와 같은 값 — 브라우저에 원래 공개되는 키이고, 쓰기는 DB 잠금(RLS)이 막는다.
import { createClient } from '@supabase/supabase-js'

export const supabase = createClient(
  'https://edhuesdnuxlbcfephutq.supabase.co',
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImVkaHVlc2RudXhsYmNmZXBodXRxIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzkwMDg5MTcsImV4cCI6MjA5NDU4NDkxN30.mnbMkGLy8UwFaOg6qdkDaV6DGZ2LyCSfOhJVB_48_HE'
)
