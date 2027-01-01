# ĐOÀN ĐỨC HÙNG — Xuân Đinh Mùi 2027

Trang profile cá nhân phiên bản Tết Nguyên Đán — nền pháo hoa tương tác toàn màn hình, đèn lồng, hoa mai đào rơi, trình phát nhạc, vòng quay lì xì đầu năm, sổ lời chúc trực tuyến và đồng hồ 24h tối giản.

- **Web online**: https://fuhotb-web.github.io/doan-duc-hung-tet/
- **Mã nguồn**: https://github.com/fuhotb-web/doan-duc-hung-tet
- **Backend**: Supabase (`profiles`, `memories`, `wishes`, `spin_results`, Storage `tet-media`, Realtime)

## Cấu trúc thư mục

```text
├── index.html
├── styles/
│   └── main.css
├── js/
│   ├── config.js           # Cấu hình Supabase URL & publishable key + fallback mặc định
│   ├── supabase-client.js  # Kết nối Supabase Data API, RPC, Storage & Realtime
│   ├── effects.js          # Canvas pháo hoa, đèn trời, hoa mai/đào, parallax
│   ├── audio.js            # Trình phát nhạc ptalove + 3 bản synth Web Audio + SFX
│   ├── wheel.js            # Vòng quay may mắn lì xì (roll server-side qua RPC roll_lixi)
│   └── app.js              # Điều phối UI, carousel, lời chúc, đồng hồ & admin modal
├── assets/
│   ├── bg.jpg              # Ảnh nền mặc định (tách từ base64)
│   ├── avatar.jpg          # Ảnh đại diện mặc định (tách từ base64)
│   └── ptalove.m4a         # Nhạc nền mặc định (tách từ base64)
└── supabase/
    └── schema.sql          # Schema Postgres, RLS policies, RPC & Storage bucket
```

## Kích hoạt tài khoản Admin chỉnh sửa trực tuyến

Mật khẩu cứng trong client đã được gỡ bỏ và thay bằng **Supabase Auth** + kiểm tra quyền `app_metadata.role = 'admin'` qua RLS:

1. Vào **Supabase Dashboard → Authentication → Users → Add user** và tạo tài khoản email/mật khẩu của bạn.
2. Trong **SQL Editor**, cấp quyền admin cho tài khoản đó (thay email tương ứng):
   ```sql
   update auth.users
      set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || '{"role":"admin"}'::jsonb
    where email = 'email-cua-ban@gmail.com';
   ```
3. Mở trang web → bấm biểu tượng **Cài đặt** (góc trên bên phải) → đăng nhập bằng tài khoản vừa tạo để chỉnh sửa thông tin, upload ảnh đại diện/ảnh nền/nhạc lên Supabase Storage và quản lý lời chúc.

## Phím tắt

- `←` / `→` hoặc lăn chuột: Chuyển tab
- `C`: Bật/tắt đồng hồ 24h toàn màn hình
- `M`: Bật/tắt nhạc nền
- `F`: Bật/tắt hiệu ứng nền
- `ESC`: Đóng đồng hồ / hộp thoại
