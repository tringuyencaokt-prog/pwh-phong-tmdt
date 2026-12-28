# Tùy biến thành bản của bạn

Mọi thứ "thuộc về thương hiệu" gom ở **một chỗ**: `config/brand.js`. Đổi ở đó (hoặc qua biến môi trường) là toàn bộ app đổi theo – tiêu đề, logo, màu giao diện, màu văn phòng 3D, biển tên trên tường, phiếu in, prompt của nhân viên AI, trang Thị trường.

## Cách 1 – sửa file (khuyên dùng)
Sao chép `config/brand.example.json` thành `config/brand.json` rồi sửa:

```json
{
  "name": "Shop Mỹ Phẩm Hoa",
  "short": "HOA",
  "website": "hoa.vn",
  "industry": "shop mỹ phẩm chính hãng bán trên Shopee",
  "slogan": "Đẹp mỗi ngày",
  "logo": "/brand/logo.png",
  "competitors": ["Guardian", "Hasaki", "Watsons"],
  "colors": { "primary": "#0f766e", "accent": "#fbbf24", "pink": "#f472b6" }
}
```
(`config/brand.json` nằm trong `.gitignore`; muốn đưa lên GitHub thì sửa thẳng phần `DEFAULT` trong `config/brand.js`.)

## Cách 2 – biến môi trường (không đụng code)
Trên Render → Environment: `BRAND_NAME`, `BRAND_SHORT`, `BRAND_WEBSITE`, `BRAND_INDUSTRY`, `BRAND_SLOGAN`, `BRAND_LOGO`, `BRAND_COMPETITORS` (cách nhau dấu phẩy), `BRAND_PRIMARY`, `BRAND_ACCENT`, `BRAND_PINK`. Biến môi trường thắng file.

## Logo
Đặt file vào `public/brand/` (PNG / SVG / GIF động đều được, cao ~80px là đẹp) rồi đặt `logo` = `/brand/ten-file.png`. Thư mục này công khai (trang đăng nhập cũng dùng).

## Màu
Chỉ cần 3 màu: `primary` (menu, nút, tường văn phòng), `accent` (nút vàng, viền), `pink` (nhấn). Các sắc đậm / nhạt tự tính. Muốn chỉnh sâu hơn: `public/style.css` dùng biến `--purple*`, `--yellow*`, `--pink*`.

## Nhân viên AI
`lib/agents.js` (tiếng Việt) và `lib/agents_en.js` (tiếng Anh) – mỗi nhân viên có `id`, `name`, `avatar`, `role`, `tasks` và hàm lấy số liệu đưa vào prompt. Đổi tên / vai trò ở đây; giữ nguyên `id` để văn phòng 3D và lịch sử chat không lệch.

## Văn phòng 3D
`public/office3d.js`:
- `const Z = {...}` (mục "vị trí các phòng"): vị trí bàn của từng nhân viên.
- Mỗi khối `// 🐕 Trợ lý Tổng hợp`, `// 🦉 Nghiên cứu Thị trường`… dựng bàn + nhân vật (hàm `husky()`, `owl()`, `parrot()`, `cat()`, `hamster()`, `bunny()`, `lion()`, `wolf()`…). Thay hàm nhân vật để đổi con vật.
- Sếp đi tuần, bảo vệ, biển tên tường, bảng Shopee ở tường phải đều nằm trong file này.

## Ngôn ngữ
Giao diện tiếng Việt; nút **English** dịch toàn bộ bằng `public/i18n.js` (thêm câu mới vào đầu `const EXACT = {`). Dữ liệu thật của khách không bị dịch.

## Dữ liệu mẫu
Chưa nối Shopee thì app hiện dữ liệu mẫu (`lib/data.js`: tên sản phẩm, shop, khách giả). Đổi danh sách sản phẩm mẫu ở đó cho hợp ngành hàng của bạn – chỉ để demo, nối Shopee xong sẽ thay bằng số thật.

## Kiểm tra sau khi đổi
```bash
npm run check   # kiểm tra cú pháp
npm run demo    # mở http://localhost:3000 với Shopee giả lập
```
