# Gia Phả Việt — Backend API & Database (SE104.R11 · Nhóm 16 · UIT)

Backend Express + TypeScript + Prisma ORM triển khai lược đồ CSDL **24 bảng** theo Chương 4 báo cáo SE104 và đồng bộ 100% với `src/types/models.ts`.

## Cài đặt & Chạy local

```bash
cd backend
cp .env.example .env
npm install
npm run db:migrate -- --name init
npm run db:seed
npm run dev
```

API chạy mặc định tại `http://localhost:4000/api`.

## Các lệnh hữu ích

| Lệnh | Mô tả |
| :--- | :--- |
| `npm run dev` | Khởi chạy server chế độ hot-reload (`tsx watch`) |
| `npm run build` | Biên dịch TypeScript sang `dist/` |
| `npm run db:generate` | Sinh Prisma Client từ `prisma/schema.prisma` |
| `npm run db:migrate` | Chạy Prisma migration |
| `npm run db:seed` | Nạp dữ liệu mẫu 24 bảng |
| `npm run db:reset` | Xóa CSDL, chạy lại migration và seed |
| `npm test` | Chạy kiểm thử tự động |

Mỗi file kiểm thử tích hợp tự tạo một CSDL tạm từ migration và dữ liệu mẫu, nên chỉ cần chạy `npm test`, không đụng tới `dev.db`.

`db:seed` xóa dữ liệu trong CSDL được chỉ định. Các thao tác ghi yêu cầu đăng nhập bằng `/api/auth/login` và gửi JWT trong header `Authorization: Bearer <token>`.

Route tách theo phân hệ trong `src/routes/`: thành viên, thành tích, kết thúc, quỹ, danh mục và tham số, sự kiện, báo cáo, xưng hô, cây, tài khoản, sao lưu.

## Quy tắc dữ liệu cần biết

- Mỗi cây có một bộ danh mục riêng, áp dụng cho 7 danh mục (LOAIQUANHE dùng chung). Dòng để trống `maCayGiaPha` là bộ mẫu của quản trị viên (`/api/settings/catalogs`): tạo cây thì chép cả bộ mẫu sang cây trong cùng giao dịch, sau đó chủ cây và quản trị viên cây sửa bộ của cây (`/api/trees/:treeId/catalogs`). Sửa, xóa mẫu không đổi cây đang có. Thêm mẫu kèm `themVaoCacCay: true` thì thêm luôn vào các cây chưa có mục trùng tên hoặc trùng mốc tuổi, cây đã có giữ nguyên. Hồ sơ và phiếu chỉ dùng được mục của chính cây đó, không dùng thẳng dòng mẫu; trong một cây không trùng tên; xóa cây thì danh mục của cây bị xóa theo.
- Tham số (`/api/settings/params`) có ngày áp dụng; đổi giá trị thì ngày áp dụng là hôm nay, phiếu và hồ sơ cũ không tính lại. Chỉ sửa, không xóa.
- Phiếu chi khen thưởng gửi `achievementId`; mỗi thành tích chỉ được thưởng một lần và không xóa được khi đã thưởng.
- Số dư quỹ được kiểm tra theo từng ngày, cả khi lập, sửa phiếu lẫn khi xóa phiếu thu.
- Định mức chi là cột `dinhMucChi` của LOAITHUCHI, để trống là không giới hạn: mỗi phiếu không vượt định mức; riêng phúng viếng tính tổng tiền cho một người, dù chia thành nhiều phiếu. Phúng viếng chỉ chi cho người đã mất, từ ngày mất trở đi; người còn sống dùng khoản "Thăm hỏi, hiếu hỷ". Khen thưởng dùng `dinhMucKhenThuong` của LOAITHANHTICH. Sửa phiếu cũ mà giữ nguyên số tiền thì không bị định mức mới chặn.
- Không ghi được hai thành tích trùng người, loại, ngày và nội dung.
- Ghi nhận kết thúc thì sự kiện sắp tới do người đó chủ trì chuyển sang người chủ trì mới, lễ mừng thọ sau ngày mất bị bỏ. Xóa hồ sơ kết thúc không đưa các sự kiện này về như cũ.
- Xóa hồ sơ kết thúc thì thành viên trở lại "Còn sống" và lễ giỗ tự tạo bị xóa theo; còn phiếu chi phúng viếng cho người đó thì không xóa được.
- Lễ giỗ bắt đầu từ năm sau năm mất. Rà soát mừng thọ không tạo lễ khi mùng 4 Tết của năm đó đã qua.
- Quyền theo cây (cột `quyen` của CHIASECAY): `Thành viên cây` chỉ xem; `Thủ quỹ cây` xem và lập, sửa, xóa phiếu thu chi; `Quản trị viên cây` làm được mọi việc của chủ cây (sửa dữ liệu, danh mục của cây, thông tin cây, công khai, tải sao lưu, mời và phân quyền, kể cả cho quản trị viên cây khác), trừ xóa cây và gỡ chủ cây. Không ai tự đổi vai của mình; muốn thôi thì rời cây. Tài khoản gắn thẳng với thành viên của cây mà không có lời mời là Thành viên cây. Phiếu ghi tài khoản lập ở `nguoiLap`, thêm `maThuQuy` nếu tài khoản gắn với người trong cây. Người khác không thấy cây, trừ khi cây công khai (`congKhai`), lúc đó họ chỉ xem phả đồ và hồ sơ. Địa chỉ, ngày sinh người còn sống và lễ mừng thọ bị ẩn với người xem cây công khai, và với thành viên, thủ quỹ không gắn với ai trong cây; thành viên không gắn với ai cũng không xem được sổ quỹ.
- `POST /api/auth/register` tạo tài khoản nhóm Thành viên; mỗi địa chỉ IP đăng ký tối đa 20 lần trong 15 phút.
- Không xóa được tài khoản đang đăng nhập, tài khoản `admin` và tài khoản đã tạo cây gia phả.
- Chỉ xóa được cây gia phả không còn dữ liệu.

## Sao lưu và khôi phục

Máy chủ tự sao lưu vào `BACKUP_DIR` (mặc định `./backups`) mỗi `BACKUP_INTERVAL_HOURS` giờ (mặc định 24) và giữ 14 bản tự động gần nhất. Người có quyền `tai-khoan` quản lý bản sao lưu ở màn hình Tài khoản & phân quyền, hoặc qua `/api/backups` và `/api/backup/restore`.

## Chuẩn Response (`ActionResult<T>`)

Mọi endpoint đều trả về JSON thống nhất:

```json
{
  "ok": true,
  "message": "Mô tả kết quả",
  "data": {}
}
```

## Tài khoản mẫu sau khi seed (mật khẩu: `123456`)

- `admin` (`NQ_ADMIN`) — Nguyễn Minh An, chủ cây Nguyễn Tộc
- `thuquy_lan` (`NQ_MEMBER`) — Trần Thị Ngọc Lan, Thủ quỹ cây của cây Nguyễn Tộc
- `thanhvien_hung` (`NQ_MEMBER`) — Nguyễn Gia Hưng, Thành viên cây của cây Nguyễn Tộc
- `khach_xem` (`NQ_GUEST`) — Khách tra cứu công khai, nút vào xem với tư cách khách dùng tài khoản này
- `baoquoc_locked` (`NQ_MEMBER`, trạng thái `Khóa`) — Dùng kiểm thử khóa tài khoản
- `dinh_nam` (`NQ_MEMBER`) — Đinh Hoàng Nam, chủ cây Đinh Tộc riêng, không thuộc cây Nguyễn Tộc
