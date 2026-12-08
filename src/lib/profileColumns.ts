// Колонки profiles, которые можно читать с сайта. Телефон и e-mail закрыты на уровне базы
// (см. supabase/profile-private-columns.sql), поэтому select('*') по profiles использовать нельзя.
export const PROFILE_PUBLIC_COLUMNS =
  'id, role, full_name, bio, category, location, is_verified, created_at, description, price, avatar_url, gallery, is_active, is_top, portfolio_images, is_admin, moderation_status, moderation_note, moderated_at, work_country, work_province, work_cities, nationwide'
