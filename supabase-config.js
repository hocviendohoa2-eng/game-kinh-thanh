/**
 * Cấu hình kết nối Supabase (Static / GitHub Pages).
 * Điền URL và Anon Key từ Supabase Dashboard -> Project Settings -> API.
 * Nếu để trống, ứng dụng sẽ tự động chạy bằng localStorage trên trình duyệt.
 */
window.SUPABASE_CONFIG = {
  url: 'https://simutvzbovkiorobghuy.supabase.co',
  anonKey: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InNpbXV0dnpib3ZraW9yb2JnaHV5Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTgzOTgzMjYsImV4cCI6MjExMzk3NDMyNn0.gOg2Jk4dpHLU40y6CaaHIz8uvR45tNSsrURy32ErHXw',
  table: 'members',
};
