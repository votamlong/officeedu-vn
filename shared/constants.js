export const APP_COLORS = {
  essentials: {
    name: 'ICDL Cơ bản CNTT & Mạng',
    short: 'CNTT & Mạng',
    primary: '#0B74B8',
    light: '#EBF6FC',
    border: '#B3DAF2',
    dark: '#074F7E',
  },
  word: {
    name: 'Microsoft Word',
    short: 'Word',
    primary: '#185ABD',
    light: '#EBF3FC',
    border: '#B8D4F4',
    dark: '#103E85',
  },
  excel: {
    name: 'Microsoft Excel',
    short: 'Excel',
    primary: '#107C41',
    light: '#EAF6EF',
    border: '#AEDCC2',
    dark: '#0A542B',
  },
  powerpoint: {
    name: 'Microsoft PowerPoint',
    short: 'PowerPoint',
    primary: '#C43E1C',
    light: '#FCEEE9',
    border: '#F3BFA9',
    dark: '#8F2B12',
  },
  system: {
    bg: '#F6F8FB',
    xp: '#FFAB19',
    pass: '#16A34A',
    fail: '#DC2626',
  },
};

export const ICDL_PPCT_MODULES = [
  {
    grade: 6,
    code: 'CE',
    name: 'Cơ bản về CNTT&TT (Computer Essentials)',
    totalPeriods: 35,
    app: 'essentials',
    topics: 'Phần cứng/Phần mềm, Desktop/Windows, Quản trị tệp & nén dữ liệu, Mạng, Bảo mật & Công nghệ xanh',
  },
  {
    grade: 6,
    code: 'OE',
    name: 'Cơ bản về Mạng trực tuyến (Online Essentials)',
    totalPeriods: 35,
    app: 'essentials',
    topics: 'Trình duyệt Web, URL/HTTPS/Cookie, Tìm kiếm nâng cao, Bản quyền, Cộng đồng trực tuyến, Email & Lịch',
  },
  {
    grade: 7,
    code: 'DOC',
    name: 'Xử lý Văn bản (Documents — Word)',
    totalPeriods: 35,
    app: 'word',
    topics: 'Chế độ xem, Ký tự đặc biệt, Tìm/Thay thế, Subscript/Superscript, Tab/Thụt lề, Styles, Bảng, Trộn thư, Trang in',
  },
  {
    grade: 7,
    code: 'PPT',
    name: 'Sử dụng Trình chiếu (Presentations — PowerPoint)',
    totalPeriods: 35,
    app: 'powerpoint',
    topics: 'Chế độ xem, Slide Master, Văn bản & Bảng, Biểu đồ tích hợp, Sơ đồ tổ chức, Hình khối, Transition/Animation',
  },
  {
    grade: 8,
    code: 'XLS',
    name: 'Sử dụng Bảng tính (Spreadsheets — Excel)',
    totalPeriods: 70,
    app: 'excel',
    topics: 'Quy tắc dữ liệu sạch, Autofill, Sort/Freeze, Công thức & Hàm (SUM/AVERAGE/MIN/MAX/COUNT/COUNTA/ROUND/IF/$), Lỗi hàm, Biểu đồ, Trang in & Dự án Trip Planner',
  },
];

export const GRADES = [6, 7, 8, 9];

export const LEVELS = [
  { id: 'co-ban', label: 'Cơ bản', badgeColor: '#16A34A' },
  { id: 'kha', label: 'Khá', badgeColor: '#185ABD' },
  { id: 'nang-cao', label: 'Nâng cao – Ôn thi', badgeColor: '#C43E1C' },
];

export const DRIVE_FOLDERS = [
  {
    id: '01-LAM-QUEN-VAN-PHONG',
    order: 1,
    name: '01-LAM-QUEN-VAN-PHONG',
    title: 'Làm quen Tin học Văn phòng & CNTT',
    description: 'Giao diện Ribbon, quản lý tệp/thư mục, nén dữ liệu, mạng trực tuyến, Email và phím tắt cơ bản.',
    apps: ['essentials', 'word', 'excel', 'powerpoint'],
    grades: [6],
    icon: 'Compass',
    color: '#185ABD',
  },
  {
    id: '02-WORD-CO-BAN-VA-NANG-CAO',
    order: 2,
    name: '02-WORD-CO-BAN-VA-NANG-CAO',
    title: 'Microsoft Word Cơ bản & Nâng cao',
    description: 'Định dạng văn bản chuẩn NĐ 30/2020, Tab/Thụt lề, Styles, bảng biểu, Header/Footer, trộn thư, mục lục tự động.',
    apps: ['word'],
    grades: [6, 7, 8, 9],
    icon: 'FileText',
    color: '#185ABD',
  },
  {
    id: '03-EXCEL-CONG-THUC-HAM',
    order: 3,
    name: '03-EXCEL-CONG-THUC-HAM',
    title: 'Excel Công thức & Hàm tính toán',
    description: 'Địa chỉ ô tương đối/tuyệt đối ($), SUM, AVERAGE, MIN, MAX, COUNT, COUNTA, ROUND, IF, COUNTIF, VLOOKUP.',
    apps: ['excel'],
    grades: [7, 8, 9],
    icon: 'Calculator',
    color: '#107C41',
  },
  {
    id: '04-EXCEL-BIEU-DO-DU-LIEU',
    order: 4,
    name: '04-EXCEL-BIEU-DO-DU-LIEU',
    title: 'Excel Biểu đồ & Xử lý dữ liệu',
    description: 'Sắp xếp, lọc dữ liệu, đóng băng hàng/cột, định dạng số/tiền tệ, vẽ biểu đồ và thiết lập trang in.',
    apps: ['excel'],
    grades: [7, 8, 9],
    icon: 'BarChart3',
    color: '#107C41',
  },
  {
    id: '05-POWERPOINT-THIET-KE-SLIDE',
    order: 5,
    name: '05-POWERPOINT-THIET-KE-SLIDE',
    title: 'PowerPoint Thiết kế Slide chuyên nghiệp',
    description: 'Slide Master, bố cục Layout, Theme màu hài hòa, chèn hình khối, biểu đồ, Sơ đồ tổ chức SmartArt.',
    apps: ['powerpoint'],
    grades: [6, 7, 8],
    icon: 'Presentation',
    color: '#C43E1C',
  },
  {
    id: '06-POWERPOINT-HIEU-UNG-TRINH-CHIEU',
    order: 6,
    name: '06-POWERPOINT-HIEU-UNG-TRINH-CHIEU',
    title: 'PowerPoint Hiệu ứng & Trình chiếu tương tác',
    description: 'Transition chuyển trang, Animation hoạt ảnh, Trigger, Hyperlink liên kết slide và chế độ trình chiếu F5.',
    apps: ['powerpoint'],
    grades: [7, 8, 9],
    icon: 'Sparkles',
    color: '#C43E1C',
  },
  {
    id: '07-DU-AN-THUC-HANH',
    order: 7,
    name: '07-DU-AN-THUC-HANH',
    title: 'Dự án Thực hành Tổng hợp & Ôn thi IC3/MOS/ICDL',
    description: 'Bài tập tổng hợp theo chủ đề thực tế trường học, Dự án Trip Planner và đề thi thử phong cách Skillsbox / ICDL.',
    apps: ['word', 'excel', 'powerpoint'],
    grades: [6, 7, 8, 9],
    icon: 'Trophy',
    color: '#FFAB19',
  },
  {
    id: '08-TAI-LIEU-PDF-VA-FILE-MAU',
    order: 8,
    name: '08-TAI-LIEU-PDF-VA-FILE-MAU',
    title: 'Kho Tài liệu PDF & File mẫu (.docx, .xlsx, .pptx)',
    description: 'Tài liệu hướng dẫn tra cứu đọc trực tiếp PDF và tệp mẫu thực hành ngoại tuyến.',
    apps: ['word', 'excel', 'powerpoint'],
    grades: [6, 7, 8, 9],
    icon: 'FolderOpen',
    color: '#475569',
  },
];

export const BADGE_DEFINITIONS = [
  { id: 'first-step', name: 'Bước chân đầu tiên', desc: 'Hoàn thành bài học lý thuyết đầu tiên', icon: 'Award', xpReq: 0 },
  { id: 'word-craft', name: 'Kiện tướng Soạn thảo', desc: 'Đạt >= 8.0 điểm bài thực hành Word', icon: 'FileText', xpReq: 100 },
  { id: 'excel-wizard', name: 'Phù thủy Bảng tính', desc: 'Đạt >= 8.0 điểm bài thực hành Excel', icon: 'Table', xpReq: 200 },
  { id: 'ppt-designer', name: 'Nhà thiết kế Slide', desc: 'Đạt >= 8.0 điểm bài thực hành PowerPoint', icon: 'Presentation', xpReq: 300 },
  { id: 'perfect-ten', name: 'Điểm 10 Tuyệt đối', desc: 'Đạt 10/10 trong một bài chấm tự động', icon: 'Star', xpReq: 150 },
  { id: 'icdl-ready', name: 'Sẵn sàng IC3 / ICDL', desc: 'Tích lũy từ 500 XP trở lên', icon: 'ShieldCheck', xpReq: 500 },
];

export function calculateLevelFromXp(xp = 0) {
  const level = Math.floor(xp / 150) + 1;
  const currentLevelXp = xp % 150;
  const nextLevelXp = 150;
  const titles = [
    'Tân binh Văn phòng',
    'Học viên Chăm chỉ',
    'Chuyên viên Thực hành',
    'Kiện tướng Tin học',
    'Bậc thầy IC3 / MOS',
    'Quán quân OfficeEdu',
  ];
  const title = titles[Math.min(level - 1, titles.length - 1)];
  return { level, currentLevelXp, nextLevelXp, title };
}
