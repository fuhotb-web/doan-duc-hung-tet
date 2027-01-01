export const SUPABASE_URL = "https://ewqacipmrwdvdznygeft.supabase.co";
export const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_cWUmrBNHaZ55iy9mj2B9Ig_APz5ZRz8";

export const DEFAULT_AVATAR_URL = "assets/avatar.jpg";
export const DEFAULT_BG_URL = "assets/bg.jpg";
export const DEFAULT_AUDIO_URL = "assets/ptalove.m4a";

export const DEFAULT_PROFILE = {
  id: 1,
  name: "ĐOÀN ĐỨC HÙNG",
  handle: "fuhotb@gmail.com",
  email: "fuhotb@gmail.com",
  year_label: "XUÂN ĐINH MÙI · 2027",
  tagline: "An Khang · Thịnh Vượng · Vạn Sự Như Ý",
  bio: "Xin chào, mình là ĐOÀN ĐỨC HÙNG tại TP. Hồ Chí Minh. Góc nhỏ lưu lại không khí đầu năm ấm áp và kết nối cùng mọi người.",
  location_tag: "TP. Hồ Chí Minh",
  mood_tag: "Sức Khỏe & Bình An",
  fb_url: "https://www.facebook.com/share/1AiRNCMkYH/",
  yt_url: "https://www.youtube.com/@HungTecno",
  tiktok_url: "https://www.tiktok.com/@on.c.hng0?_r=1&_t=ZS-9Chw80T3TvD",
  avatar_url: "",
  bg_url: "",
  audio_url: "",
  audio_title: "ptalove",
  default_track: "custom",
  bg_dim: 54,
  bg_blur: 1,
};

export const DEFAULT_MEMORIES = [
  {
    id: 1,
    sort_order: 1,
    badge: "01",
    badge_theme: "amber",
    title: "Chợ hoa chiều cuối năm",
    description: "Dạo giữa sắc vàng hoa mai và nhịp phố rộn ràng đón xuân mới.",
  },
  {
    id: 2,
    sort_order: 2,
    badge: "02",
    badge_theme: "rose",
    title: "Mâm trà & sum vầy",
    description: "Cả nhà quây quần trò chuyện, rót chén trà ấm thơm mùi sen.",
  },
  {
    id: 3,
    sort_order: 3,
    badge: "03",
    badge_theme: "red",
    title: "Đêm pháo hoa giao thừa",
    description: "Chạm bất kỳ vùng nền nào để thả một chùm pháo hoa ngay tại chỗ.",
  },
];

export const WHEEL_PRIZES = [
  { label: "5k",   value: 5000,   weight: 34, c1: "#9f1239", c2: "#4c0519", text: "#fef3c7", sub: "Lộc Xuân" },
  { label: "10k",  value: 10000,  weight: 30, c1: "#f59e0b", c2: "#92400e", text: "#fffdf5", sub: "May Mắn" },
  { label: "20k",  value: 20000,  weight: 22, c1: "#7f1d1d", c2: "#3b070c", text: "#fde047", sub: "An Khang" },
  { label: "50k",  value: 50000,  weight: 10, c1: "#ea580c", c2: "#7c2d12", text: "#fffbeb", sub: "Thịnh Vượng" },
  { label: "100k", value: 100000, weight: 4,  c1: "#dc2626", c2: "#6b0f16", text: "#fef08a", sub: "Đại Lộc" },
];
