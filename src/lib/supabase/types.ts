export interface ProfileRow {
  id: string;
  username: string | null;
  display_name: string;
  preferred_language: 'ar' | 'en';
  avatar_seed: string;
  created_at: string;
  updated_at: string;
}
